/* =========================================================
   CARROM - 규칙/득점/턴 상태 관리 (물리엔진과 분리)
   팀 0 = 흰색, 팀 1 = 검은색
   ========================================================= */
(function (G) {
  'use strict';
  const R = {};
  R.COLORS = ['white', 'black'];
  R.COLOR_KO = ['흰색', '검은색'];
  R.TOTAL = 9;

  // config: { mode:'2p'|'4p', seats:[{pos,team,name,ctrl,diff,cid}], roundsToWin }
  R.createMatch = function (config) {
    const m = {
      mode: config.mode,
      seats: config.seats.map(s => Object.assign({}, s)),
      roundsToWin: config.roundsToWin || 1,
      round: 1, roundWins: [0, 0], points: [0, 0],
      breakTeam: 0, turn: 0, extra: false, shotNo: 0,
      over: false, winner: -1, roundWinner: -1
    };
    R.resetRound(m);
    return m;
  };

  R.resetRound = function (m) {
    m.onBoard = [9, 9];
    m.queen = { state: 'board', team: -1, seat: -1 };   // board | pending | covered
    m.due = [0, 0];
    m.extra = false;
    m.roundWinner = -1;
    m.turn = m.seats.findIndex(s => s.team === m.breakTeam);
    if (m.turn < 0) m.turn = 0;
  };

  R.seat = function (m) { return m.seats[m.turn]; };
  R.teamName = function (m, t) {
    if (m.mode === '4p') return (t === 0 ? '흰색 팀' : '검은색 팀');
    const s = m.seats.find(x => x.team === t);
    return s ? s.name : R.COLOR_KO[t];
  };
  R.queenText = function (m) {
    const q = m.queen;
    if (q.state === 'board') return '퀸 미획득';
    if (q.state === 'pending') return '퀸 포켓 성공 · 커버 대기 (' + R.COLOR_KO[q.team] + ')';
    return '퀸 커버 완료 (' + R.COLOR_KO[q.team] + ')';
  };

  /* 샷 결과 평가
     shot: { pocketed:['white','black','queen',...], strikerIn:bool }
     반환: { foul, ret:[흰복귀, 검복귀], queenBack, cont, msgs:[], sounds:[], roundWinner, matchOver } */
  R.evaluate = function (m, shot) {
    const seat = m.seats[m.turn], T = seat.team, O = 1 - T;
    const col = R.COLORS;
    const cnt = t => shot.pocketed.filter(x => x === t).length;
    let own = cnt(col[T]), opp = cnt(col[O]);
    const qIn = shot.pocketed.indexOf('queen') >= 0;
    const res = { foul: false, ret: [0, 0], queenBack: false, cont: false, msgs: [], sounds: [], roundWinner: -1, matchOver: false, scored: [own, opp], team: T };
    m.onBoard[T] -= own; m.onBoard[O] -= opp;
    let foul = !!shot.strikerIn;
    if (foul) { res.msgs.push(['파울 · 스트라이커 포켓', 'foul']); }

    const penalty = () => {
      // 이미 넣은 자기 원반 1개 반납, 없으면 빚(due)으로 기록
      const off = R.TOTAL - m.onBoard[T] - res.ret[T];
      if (off > 0) { res.ret[T] += 1; res.msgs.push(['벌칙 · 원반 1개 중앙 복귀', 'foul']); }
      else { m.due[T] += 1; res.msgs.push(['벌칙 · 다음에 넣는 원반 1개 반납', 'foul']); }
    };

    // --- 퀸 처리 ---
    const wasPending = m.queen.state === 'pending' && m.queen.seat === m.turn;
    if (wasPending) {
      if (!foul && own > 0) {
        m.queen = { state: 'covered', team: T, seat: m.turn };
        res.msgs.push(['퀸 커버 성공!', 'queen']); res.sounds.push('queenCover');
      } else {
        m.queen = { state: 'board', team: -1, seat: -1 }; res.queenBack = true;
        res.msgs.push(['퀸 커버 실패 · 퀸 중앙 복귀', 'warn']);
      }
    }
    if (qIn) {
      if (foul) {
        m.queen = { state: 'board', team: -1, seat: -1 }; res.queenBack = true;
        res.msgs.push(['파울로 퀸 중앙 복귀', 'warn']);
      } else if (own > 0) {
        m.queen = { state: 'covered', team: T, seat: m.turn };
        res.msgs.push(['퀸 포켓 + 즉시 커버!', 'queen']); res.sounds.push('queenCover');
      } else {
        m.queen = { state: 'pending', team: T, seat: m.turn };
        res.msgs.push(['퀸 포켓! 다음 샷에서 커버하세요', 'queen']); res.sounds.push('queenPocket');
      }
    }

    // --- 파울: 이번에 넣은 자기 원반 복귀 + 벌칙 ---
    if (foul) {
      res.ret[T] += own;
      penalty();
    } else if (own > 0 && m.due[T] > 0) {
      const k = Math.min(own, m.due[T]);
      res.ret[T] += k; m.due[T] -= k;
      res.msgs.push(['밀린 벌칙 · 원반 ' + k + '개 반납', 'warn']);
    }

    // --- 마지막 원반 규칙 ---
    const ownLeft = m.onBoard[T] + res.ret[T];
    if (!foul && own > 0 && ownLeft === 0 && m.queen.state !== 'covered') {
      foul = true;
      res.ret[T] += own;
      res.msgs.push(['퀸 처리 전 마지막 원반 · 파울', 'foul']);
      penalty();
    }
    const oppLeft = m.onBoard[O] + res.ret[O];
    if (opp > 0 && oppLeft === 0) {
      res.ret[O] += opp;
      if (!foul) { foul = true; res.msgs.push(['상대의 마지막 원반을 넣음 · 파울', 'foul']); penalty(); }
      else res.msgs.push(['상대의 마지막 원반은 중앙 복귀', 'warn']);
    }
    // 실제 반납 수량 제한
    res.ret[T] = Math.min(res.ret[T], R.TOTAL - m.onBoard[T]);
    res.ret[O] = Math.min(res.ret[O], R.TOTAL - m.onBoard[O]);
    m.onBoard[T] += res.ret[T]; m.onBoard[O] += res.ret[O];
    res.foul = foul;
    if (foul) res.sounds.unshift('foul');

    if (opp > 0 && !(oppLeft === 0)) res.msgs.push([R.COLOR_KO[O] + ' 원반 ' + opp + '개 · 상대 득점', 'info']);

    // --- 승리 판정 ---
    if (m.queen.state === 'covered' && m.onBoard[T] === 0) {
      res.roundWinner = T;
    }
    // --- 턴 진행 ---
    res.cont = !foul && res.roundWinner < 0 && (own > 0 || (qIn && m.queen.state === 'pending'));
    if (res.roundWinner >= 0) {
      const pts = m.onBoard[O] + (m.queen.team === T ? 3 : 0);
      m.points[T] += pts; m.roundWins[T] += 1; m.roundWinner = T;
      res.points = pts;
      if (m.roundWins[T] >= m.roundsToWin) { m.over = true; m.winner = T; res.matchOver = true; }
    } else if (!res.cont) {
      m.turn = (m.turn + 1) % m.seats.length;
    }
    m.extra = res.cont;
    m.shotNo++;
    return res;
  };

  R.nextRound = function (m) {
    m.round += 1;
    m.breakTeam = 1 - m.breakTeam;
    R.resetRound(m);
  };

  R.rulesText = [
    ['목표', '자기 색 원반 9개를 모두 네 모서리 포켓에 넣고, 빨간 퀸을 넣은 뒤 커버까지 완료하면 라운드 승리입니다.'],
    ['샷', '스트라이커를 자기 발사선 위에 놓고 뒤로 당겨 놓으면 발사됩니다. 당긴 거리가 힘, 반대 방향이 조준 방향입니다. 뒤쪽(자기 쪽)으로는 쏠 수 없습니다.'],
    ['추가 샷', '자기 원반을 넣으면(파울 없이) 한 번 더 칩니다. 넣지 못하면 다음 사람 차례입니다. 4인전은 반시계 방향으로 돌아가며 파트너는 마주 앉습니다.'],
    ['상대 원반', '상대 원반을 넣으면 상대의 득점이 됩니다(원반은 그대로 빠짐).'],
    ['퀸', '퀸을 넣은 샷에서 자기 원반도 넣으면 즉시 커버. 퀸만 넣었다면 바로 이어지는 추가 샷에서 자기 원반을 넣어야 커버됩니다. 실패하면 퀸은 중앙으로 돌아옵니다.'],
    ['파울', '스트라이커가 포켓에 들어가면 파울: 이번에 넣은 자기 원반은 중앙 복귀, 이미 넣은 원반 1개도 벌칙으로 복귀(없으면 다음에 넣을 때 반납). 같은 샷의 퀸도 복귀하고 차례가 넘어갑니다.'],
    ['마지막 원반', '퀸이 커버되기 전에 자기 마지막 원반을 넣거나, 상대의 마지막 원반을 넣으면 파울입니다.'],
    ['잘못된 위치', '스트라이커가 다른 원반과 겹치거나 발사선을 벗어나면 발사할 수 없습니다.'],
    ['점수', '라운드 승자는 상대가 남긴 원반 수만큼 점수, 퀸을 직접 커버했다면 +3점을 얻습니다.']
  ];

  G.CarromRules = R;
})(typeof window !== 'undefined' ? window : globalThis);
