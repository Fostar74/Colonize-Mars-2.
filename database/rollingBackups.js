const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const SQLite = require("better-sqlite3");

const dailyInterval = 86400000;
const limit = 128 * 1024 * 1024;
const prefix = "rolling-v1";
const magic = Buffer.from("CMR1");
const hash = data => crypto.createHash("sha256").update(data).digest("hex");
const validSlot = slot => ["daily","predeploy"].includes(slot);
const objectKey = (slot,index) => `${prefix}/${slot}/${index}.sqlite3.enc`;

const chunkSize = 1024 * 1024;
const headerSize = 48;

async function encryptSnapshot(filename,size,passphrase) {
  const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);
  const key=crypto.scryptSync(passphrase,salt,32);
  const cipher=crypto.createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(magic);
  const bytes=Buffer.allocUnsafe(headerSize+size);
  const plaintextHash=crypto.createHash("sha256");
  const chunk=Buffer.allocUnsafe(chunkSize);
  const snapshot=await fs.open(filename,"r");
  try {
    for(let offset=0;offset<size;){
      const {bytesRead}=await snapshot.read(chunk,0,Math.min(chunk.length,size-offset),offset);
      if(!bytesRead)throw new Error("Snapshot ended before its verified size");
      const input=chunk.subarray(0,bytesRead);
      plaintextHash.update(input);
      cipher.update(input).copy(bytes,headerSize+offset);
      offset+=bytesRead;
    }
  } finally {
    await snapshot.close();
  }
  cipher.final();
  magic.copy(bytes,0);
  salt.copy(bytes,4);
  iv.copy(bytes,20);
  cipher.getAuthTag().copy(bytes,32);
  return {bytes,sqliteHash:plaintextHash.digest("hex")};
}

async function decryptSnapshot(bytes,passphrase,filename,sqliteHash) {
  if(bytes.length<headerSize||!bytes.subarray(0,4).equals(magic))throw new Error("Invalid encrypted snapshot");
  const key=crypto.scryptSync(passphrase,bytes.subarray(4,20),32);
  const decipher=crypto.createDecipheriv("aes-256-gcm",key,bytes.subarray(20,32));
  decipher.setAAD(magic);
  decipher.setAuthTag(bytes.subarray(32,headerSize));
  const plaintextHash=crypto.createHash("sha256");
  const file=await fs.open(filename,"wx",0o600);
  try {
    try {
      for(let offset=headerSize;offset<bytes.length;offset+=chunkSize){
        const chunk=decipher.update(bytes.subarray(offset,offset+chunkSize));
        plaintextHash.update(chunk);
        await file.writeFile(chunk);
      }
      decipher.final();
      if(plaintextHash.digest("hex")!==sqliteHash)throw new Error("Snapshot hash verification failed");
    } finally {
      await file.close();
    }
    integrity(filename);
  } catch(error) {
    await fs.rm(filename,{force:true});
    throw error;
  }
}

function integrity(filename) {
  const db=new SQLite(filename,{readonly:true,fileMustExist:true});
  try {
    const rows=db.pragma("integrity_check");
    if(rows.length!==1||rows[0].integrity_check!=="ok")throw new Error("SQLite integrity check failed");
  } finally {
    db.close();
  }
}

function decodePointer(object,slot) {
  if(!object)return null;
  if(object.bytes.length>4096||!/^"[a-f0-9]+"$/i.test(object.etag||""))throw new Error("Invalid backup pointer");
  const pointer=JSON.parse(object.bytes.toString("utf8"));
  if(pointer.version!==1||pointer.slot!==slot||![0,1].includes(pointer.index)||
    !Number.isSafeInteger(pointer.createdAt)||pointer.createdAt<0||
    !/^[a-f0-9]{64}$/.test(pointer.ciphertextHash)||!/^[a-f0-9]{64}$/.test(pointer.sqliteHash)) {
    throw new Error("Invalid backup pointer");
  }
  return pointer;
}

async function runRollingBackup({source,storage,passphrase,slot,now=Date.now()}) {
  if(!validSlot(slot)||typeof passphrase!=="string"||!/^[A-Za-z0-9_-]{32,}$/.test(passphrase))throw new Error("Invalid backup configuration");
  const pointerKey=`${prefix}/${slot}/current.json`;
  const currentObject=await storage.get(pointerKey);
  const current=decodePointer(currentObject,slot);
  if(slot==="daily"&&current&&now>=current.createdAt&&now-current.createdAt<dailyInterval) {
    return {skipped:true,createdAt:current.createdAt};
  }

  const folder=await fs.mkdtemp(path.join(os.tmpdir(),"cm-r2-backup-"));
  try {
    const snapshot=path.join(folder,"snapshot.sqlite");
    const original=new SQLite(source,{readonly:true,fileMustExist:true,timeout:5000});
    try {
      await original.backup(snapshot);
    } finally {
      original.close();
    }
    const size=(await fs.stat(snapshot)).size;
    if(size<1||size>limit)throw new Error("Backup size exceeds the verified storage bound");
    integrity(snapshot);
    let encrypted=await encryptSnapshot(snapshot,size,passphrase);
    const index=current?1-current.index:0;
    const key=objectKey(slot,index);
    const pointer={version:1,slot,index,createdAt:now,ciphertextHash:hash(encrypted.bytes),sqliteHash:encrypted.sqliteHash};

    // Write only the inactive object in this slot. The published copy remains untouched.
    await storage.put(key,encrypted.bytes);
    encrypted=null;
    const fetched=await storage.get(key);
    if(!fetched||hash(fetched.bytes)!==pointer.ciphertextHash)throw new Error("Ciphertext verification failed");
    await decryptSnapshot(fetched.bytes,passphrase,path.join(folder,"restored.sqlite"),pointer.sqliteHash);
    await storage.put(pointerKey,Buffer.from(JSON.stringify(pointer)),currentObject?{"If-Match":currentObject.etag}:{"If-None-Match":"*"});
    const published=decodePointer(await storage.get(pointerKey),slot);
    if(published?.ciphertextHash!==pointer.ciphertextHash)throw new Error("Backup pointer verification failed");
    return {key,createdAt:now,integrity:"ok"};
  } finally {
    await fs.rm(folder,{force:true,recursive:true});
  }
}

async function restoreRollingBackup({storage,passphrase,slot,destination}) {
  if(!validSlot(slot))throw new Error("Invalid backup slot");
  const pointer=decodePointer(await storage.get(`${prefix}/${slot}/current.json`),slot);
  if(!pointer)throw new Error("No verified backup");
  const object=await storage.get(objectKey(slot,pointer.index));
  if(!object||hash(object.bytes)!==pointer.ciphertextHash)throw new Error("Ciphertext verification failed");
  const folder=await fs.mkdtemp(path.join(path.dirname(destination),".cm-r2-restore-"));
  try {
    const verified=path.join(folder,"verified.sqlite");
    await decryptSnapshot(object.bytes,passphrase,verified,pointer.sqliteHash);
    await fs.link(verified,destination);
  } finally {
    await fs.rm(folder,{force:true,recursive:true});
  }
  return {createdAt:pointer.createdAt,integrity:"ok"};
}

module.exports={runRollingBackup,restoreRollingBackup,dailyInterval,limit,hash};
