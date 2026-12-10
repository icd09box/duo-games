// 같은 그림 찾기 컴퓨터(보통): 엎어진 카드가 있어 perfect: false. 화면에 앞면으로 보이는 카드(상대가 놓친 두 장,
// 내가 방금 뒤집은 첫 장)를 mem.known(칸 → 그림)에 적되 새로 본 카드는 85%만 기억한다(가끔 잊음).
// 첫 장: 아는 짝이 있으면 그 짝, 없으면 처음 보는 카드. 둘째 장: 첫 장의 짝을 알면 그 칸, 모르면
// 남은 모르는 카드가 적을 때(맞을 확률이 클 때)만 모르는 카드를, 아니면 아는 카드를 뒤집어 상대에게 새 정보를 덜 준다.
// 내가 둘째로 뒤집은 카드는 상대 차례에 엎어지므로 observe(화면이 바뀔 때마다 호출)로도 본다.
const REMEMBER = 0.85;

/** 앞면으로 보이는 카드를 적어 둔다(새로 본 카드는 85%만) */
function remember(v, mem, rnd) {
  mem.known = mem.known || {};   // 칸 → 그림
  mem.seen = mem.seen || {};     // `${칸}@${남은 실패 수}` → 이미 기억할지 정함
  v.cards.forEach((x, i) => {
    if (x.state === 'found') { delete mem.known[i]; return; }
    if (x.state !== 'up' || mem.known[i] === x.pic) return;
    const k = `${i}@${v.missesLeft}`;
    if (k in mem.seen) return;
    mem.seen[k] = true;
    if (rnd() < REMEMBER) mem.known[i] = x.pic; else delete mem.known[i];
  });
}

export default {
  perfect: false,
  cands: false,   // 버튼 목록을 안 쓰고 수를 직접 만든다(화면 따라가기 건너뜀)
  // 화면이 바뀔 때마다(내 차례가 아니어도) 앞면 카드를 본다 — 내가 둘째로 뒤집은 카드는 상대 차례에 엎어지니까
  observe(v, { rnd, mem }) { if (v && !v.over) remember(v, mem, rnd); },
  pick(v, cands, { rnd, mem }) {
    if (!v || v.over || !v.myTurn) return null;
    remember(v, mem, rnd);
    const can = v.cards.map((x, i) => i).filter(i => v.cards[i].state === 'down' || (v.cards[i].state === 'up' && v.cards[i].miss));
    const flip = i => ({ type: 'flip', i });
    const any = list => list[Math.floor(rnd() * list.length)];
    if (!can.length) return null;
    if (!v.second) {
      const byPic = {};
      for (const i of can) if (mem.known[i] != null) (byPic[mem.known[i]] = byPic[mem.known[i]] || []).push(i);
      const pairs = Object.values(byPic).filter(l => l.length >= 2);
      if (pairs.length) return flip(any(pairs)[0]);
      const fresh = can.filter(i => mem.known[i] == null);
      return flip(any(fresh.length ? fresh : can));
    }
    const up = v.cards.findIndex(x => x.state === 'up' && !x.miss);
    const pic = up >= 0 ? v.cards[up].pic : null;
    const rest = can.filter(i => i !== up);
    const twin = rest.filter(i => mem.known[i] === pic);
    if (twin.length) return flip(twin[0]);
    const fresh = rest.filter(i => mem.known[i] == null), known = rest.filter(i => mem.known[i] != null);
    if (fresh.length && (fresh.length <= 6 || !known.length || rnd() < 0.3)) return flip(any(fresh));
    return flip(any(known.length ? known : rest));
  },
};
