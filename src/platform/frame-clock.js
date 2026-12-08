/** Gate expensive work on high-refresh displays, without basing game speed on rendered frames. */
class FrameClock {
  constructor(now=0) {this.reset(now);}
  reset(now) {this.last=now;this.next=now;}
  tick(now,fps) {
    if(!Number.isFinite(now) || !Number.isFinite(fps) || fps<=0) return null;
    if(now+.5<this.next) return null;
    const period=1000/fps,elapsed=Math.max(0,(now-this.last)/1000);
    const overdue=Math.max(0,now-this.next);
    this.next=now+period-overdue%period;this.last=now;
    return Math.min(.1,elapsed);
  }
}
export { FrameClock };
