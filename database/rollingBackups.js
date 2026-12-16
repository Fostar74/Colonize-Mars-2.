const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const {createReadStream} = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const SQLite = require("better-sqlite3");

const dailyInterval = 86400000;
const limit = 512 * 1024 * 1024;
const prefix = "rolling-v1";
const magic = Buffer.from("CMR1");
const hash = data => crypto.createHash("sha256").update(data).digest("hex");
const validSlot = slot => ["daily","predeploy"].includes(slot);
const objectKey = (slot,index) => `${prefix}/${slot}/${index}.sqlite3.enc`;

const chunkSize = 1024 * 1024;
const headerSize = 48;

async function hashFile(filename) {
  const digest = crypto.createHash("sha256");
  for await (const chunk of createReadStream(filename,{highWaterMark:chunkSize})) digest.update(chunk);
  return digest.digest("hex");
}

async function encryptSnapshot(filename,destination,passphrase) {
  const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);
  const key=crypto.scryptSync(passphrase,salt,32);
  const cipher=crypto.createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(magic);
  const plaintextHash=crypto.createHash("sha256");
  const encrypted=await fs.open(destination,"wx",0o600);
  try {
    await encrypted.writeFile(Buffer.alloc(headerSize));
    for await (const chunk of createReadStream(filename,{highWaterMark:chunkSize})) {
      plaintextHash.update(chunk);
      await encrypted.writeFile(cipher.update(chunk));
    }
    cipher.final();
    const header=Buffer.concat([magic,salt,iv,cipher.getAuthTag()]);
    const {bytesWritten}=await encrypted.write(header,0,header.length,0);
    if(bytesWritten!==header.length)throw new Error("Incomplete encrypted snapshot header");
  } finally {
    await encrypted.close();
  }
  return plaintextHash.digest("hex");
}

async function decryptSnapshot(source,passphrase,filename,sqliteHash) {
  const input=await fs.open(source,"r");
  const header=Buffer.alloc(headerSize);
  let bytesRead;
  try {
    ({bytesRead}=await input.read(header,0,headerSize,0));
  } finally {
    await input.close();
  }
  if(bytesRead!==headerSize||!header.subarray(0,4).equals(magic))throw new Error("Invalid encrypted snapshot");
  const key=crypto.scryptSync(passphrase,header.subarray(4,20),32);
  const decipher=crypto.createDecipheriv("aes-256-gcm",key,header.subarray(20,32));
  decipher.setAAD(magic);
  decipher.setAuthTag(header.subarray(32));
  const plaintextHash=crypto.createHash("sha256");
  const file=await fs.open(filename,"wx",0o600);
  try {
    try {
      for await (const encrypted of createReadStream(source,{start:headerSize,highWaterMark:chunkSize})) {
        const chunk=decipher.update(encrypted);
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

async function fetchVerified(storage,key,destination,expectedHash) {
  const received=storage.getFile ? await storage.getFile(key,destination) : await storage.get(key);
  if (!received) throw new Error("Ciphertext verification failed");
  if (!storage.getFile) await fs.writeFile(destination,received.bytes,{mode:0o600});
  const size=(await fs.stat(destination)).size;
  if (size<=headerSize || size>limit+headerSize || await hashFile(destination)!==expectedHash)
    throw new Error("Ciphertext verification failed");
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
    const encrypted=path.join(folder,"snapshot.enc");
    const sqliteHash=await encryptSnapshot(snapshot,encrypted,passphrase);
    await fs.rm(snapshot);
    const index=current?1-current.index:0;
    const key=objectKey(slot,index);
    const pointer={version:1,slot,index,createdAt:now,ciphertextHash:await hashFile(encrypted),sqliteHash};

    // Publish only after re-downloading and authenticating the inactive slot.
    if (storage.putFile) await storage.putFile(key,encrypted,pointer.ciphertextHash);
    else await storage.put(key,await fs.readFile(encrypted));
    await fs.rm(encrypted);
    await fetchVerified(storage,key,encrypted,pointer.ciphertextHash);
    await decryptSnapshot(encrypted,passphrase,path.join(folder,"restored.sqlite"),pointer.sqliteHash);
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
  const folder=await fs.mkdtemp(path.join(path.dirname(destination),".cm-r2-restore-"));
  try {
    const verified=path.join(folder,"verified.sqlite");
    const encrypted=path.join(folder,"snapshot.enc");
    await fetchVerified(storage,objectKey(slot,pointer.index),encrypted,pointer.ciphertextHash);
    await decryptSnapshot(encrypted,passphrase,verified,pointer.sqliteHash);
    await fs.link(verified,destination);
  } finally {
    await fs.rm(folder,{force:true,recursive:true});
  }
  return {createdAt:pointer.createdAt,integrity:"ok"};
}

module.exports={runRollingBackup,restoreRollingBackup,dailyInterval,limit,hash};
