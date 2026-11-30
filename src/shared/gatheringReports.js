export const isGatheringReportNotice=notice=>["gathering_return","alliance_mine_recalled"].includes(notice?.kind);

export function gatheringReportNoticeText(notice,{t,label,locale}) {
  const recalled=notice.kind==="alliance_mine_recalled";
  const title=recalled
    ? t("Your alliance recalled your gathering army and its resources.","Алиансът върна армията ти от добива заедно с ресурсите.")
    : t("Your army and resources returned from gathering.","Армията и ресурсите ти се върнаха от добива.");
  const match=/^(Gold|Iron|Water|Solar) · ([\d,]+)$/.exec(notice.allianceName);
  if(!match)return title;
  const amount=Number(match[2].replaceAll(",",""));
  return title+" · "+label(match[1])+" · "+amount.toLocaleString(locale);
}
