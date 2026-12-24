const closesAt=Date.parse("2026-12-25T00:00:00Z");
const opensAt=Date.parse("2027-01-02T00:00:00Z");

function holidayStatus(now=Date.now()){
  return {closed:now>=closesAt&&now<opensAt,upcoming:now<closesAt,closesAt,opensAt,serverTime:now};
}

function restrictHolidayAccess(req,res,next){
  const status=holidayStatus();
  if(!status.closed)return next();
  res.set("Cache-Control","no-store").status(503).json({...status,code:"HOLIDAY_CLOSURE",message:"Holiday vacation. Gameplay reopens January 2, 2027 at 00:00 UTC."});
}

module.exports={holidayStatus,restrictHolidayAccess};
