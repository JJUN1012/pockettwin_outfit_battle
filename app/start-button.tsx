"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { canStartGame, createGame } from "../lib/game/create";
import { saveGame } from "../lib/game/storage";
import { playSfx, unlockAudio } from "../lib/sound/engine";

// 누른 뒤 비활성 상태를 두지 않는다. cacheComponents는 뒤로 가기로 돌아온 홈 화면의 상태를
// 그대로 복원하므로, "시작 중" 상태가 남으면 버튼이 계속 막힌다. 여러 번 눌러도 마지막 새 게임이 쓰인다.
export function StartButton() {
  const router = useRouter();
  const enabled = canStartGame();
  const [storageBlocked, setStorageBlocked] = useState(false);

  function start() {
    // 게임 진행은 sessionStorage가 기준이다. 저장할 수 없으면 /game에서 바로 홈으로 돌아오므로 시작하지 않는다.
    if (!saveGame(createGame())) {
      setStorageBlocked(true);
      return;
    }
    setStorageBlocked(false);
    unlockAudio();
    playSfx("gameStart");
    router.push("/game");
  }

  return (
    <div className="flex w-full flex-col items-center gap-1">
      <button type="button" onClick={start} disabled={!enabled} className="ui-btn ui-btn-accent w-full text-lg">
        게임 시작
      </button>
      {!enabled && <p className="pb-1 text-xs text-ink-soft">코디가 8개 이상 필요해요.</p>}
      {storageBlocked && (
        <p role="alert" className="pb-1 text-center text-xs text-rose-deep">
          브라우저 저장소를 쓸 수 없어 게임을 시작할 수 없어요. 사이트 데이터 차단을 풀어 주세요.
        </p>
      )}
    </div>
  );
}
