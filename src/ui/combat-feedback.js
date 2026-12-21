// Keep urgent combat feedback local and brief. Persistent HUD/roster already carries the full state.
function floaterLabel(value) {
  const text=String(value);
  if(text.startsWith('丧尸投石') || /护盾 −\d+$/.test(text)) return text;
  if(/^(高铁|熔岩喷发|冰层断裂|流沙塌陷|峡谷落石|毒雾泄漏|废车殉爆|桥面坍塌|冲压机|牵引车|涌水|断桥|激光门|木门|锯齿切割|地刺|冰墙|油桶|低温桶|撞毁补给)/.test(text)) return text;
  if(/^[\d]+$/.test(text)) return text;
  if(/归队|霜电连锁|燃烧连爆|获得 |换装 /.test(text)) return null;
  if(/精准闪避/.test(text)) return `↔${text.match(/\+\d+/)?.[0] || ''}ϟ`;
  if(/护盾格挡/.test(text)) return '护盾 −1';
  if(/护甲击破/.test(text)) return '◇ ↓';
  if(/霜蚀/.test(text)) return '❄ ↓';
  if(/疫病治疗/.test(text)) return '✚';
  if(/召唤/.test(text)) return '⚠ +';
  if(text==='精英掉落医疗箱') return text;
  if(/医疗箱/.test(text)) return '✚ +5 · ◇ +1';
  if(/磁铁/.test(text)) return '∩';
  if(/坦克|铲车|无人机/.test(text) && !/\+\d/.test(text)) return null;
  if(/门已翻转/.test(text)) return '⇄';
  const gains=text.match(/[+−\-×÷]\d+(?:%|层)?/g);
  if(gains) {
    const symbol=/射速|弹药/.test(text)?'»':/护盾/.test(text)?'◇':/伤害/.test(text)?'◎':/金币|🪙|回收|摧毁|清除|撞碎/.test(text)?'🪙':/充能/.test(text)?'ϟ':'👥';
    return `${symbol} ${gains.join(' · ')}`;
  }
  return text.length<=8?text:null;
}

const SILENT_NOTICES=new Set(['流派联动','威胁识别','强化已装配','补给路线','精英路线']);
function noticeVisual(badge,title) {
  if(SILENT_NOTICES.has(badge) || badge.startsWith('遭遇 ')) return null;
  const art=/无人机|空中支援/.test(badge+title)?'wingman':/护盾|装甲|重装/.test(badge+title)?'armor':/轨道|空袭|轰炸/.test(badge+title)?'battery':/磁铁|补给/.test(badge+title)?'recovery':/黄金|金币/.test(badge+title)?'salvage':/超载/.test(badge+title)?'assault':'marksman';
  return {art,title:title.replace(/^(获得 |换装 )/,'').replace(/[！!]/g,'').slice(0,16)};
}

export { floaterLabel, noticeVisual };
