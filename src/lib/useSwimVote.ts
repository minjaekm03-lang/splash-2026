"use client";

import { useCallback, useRef, useState } from "react";
import {
  applySwimVoteChoice,
  emptySwimVoteFlags,
  summarizeSwimVotes,
  type SwimVoteChoice,
  type SwimVoteResponse,
} from "./swimVote";

export interface SwimVoteHandle {
  data: SwimVoteResponse | null;
  loading: boolean;
  error: string;
  /** 서버에서 이번 주말 현황을 다시 읽는다 */
  load: () => Promise<void>;
  /** 한 사람의 선택지를 토글한다 — 화면은 먼저 바뀌고(낙관적) 실패하면 서버 상태로 되돌린다 */
  toggle: (member: string, choice: SwimVoteChoice) => Promise<void>;
  /** 이번 주말 투표를 모두 비운다 */
  reset: () => Promise<void>;
}

const FETCH_ERROR = "투표 현황을 불러오지 못했어요.";
const SAVE_ERROR = "투표를 저장하지 못했어요.";
const RESET_ERROR = "투표를 초기화하지 못했어요.";

/**
 * 김민재 님 전용 주말 수영 투표 상태 훅.
 * enabled=false(다른 모임원)이면 아무 요청도 보내지 않는다.
 */
export function useSwimVote(enabled: boolean): SwimVoteHandle {
  const [data, setData] = useState<SwimVoteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const dataRef = useRef<SwimVoteResponse | null>(null);
  const loadSeqRef = useRef(0);
  const sendSeqRef = useRef(0);
  // 빠르게 연달아 눌러도 POST가 보낸 순서대로 서버에 반영되도록 한 줄로 세운다.
  // (동시에 보내면 네트워크에서 순서가 뒤바뀌거나 서버 저장이 서로 덮어쓸 수 있다)
  const sendQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueSend = useCallback((task: () => Promise<void>) => {
    const run = sendQueueRef.current.then(task, task);
    sendQueueRef.current = run.catch(() => {});
    return run;
  }, []);
  const applyData = useCallback((next: SwimVoteResponse | null) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const load = useCallback(async () => {
    if (!enabled) return;
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await fetch("/api/swim-vote", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.weekend) {
        throw new Error(
          typeof json?.error === "string" ? json.error : FETCH_ERROR
        );
      }
      if (seq === loadSeqRef.current) {
        applyData(json as SwimVoteResponse);
        setError("");
      }
    } catch (e) {
      if (seq === loadSeqRef.current) {
        setError(e instanceof Error && e.message ? e.message : FETCH_ERROR);
      }
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [enabled, applyData]);

  const toggle = useCallback(
    async (member: string, choice: SwimVoteChoice) => {
      if (!enabled) return;
      const current = dataRef.current;
      if (!current) {
        void load();
        return;
      }

      // 낙관적 반영 — 탭하는 즉시 숫자와 배지가 바뀐다
      const optimisticVotes = {
        ...current.votes,
        [member]: applySwimVoteChoice(
          current.votes[member] || emptySwimVoteFlags(),
          choice
        ),
      };
      applyData({
        ...current,
        votes: optimisticVotes,
        summary: summarizeSwimVotes(optimisticVotes, current.members),
      });

      const seq = ++sendSeqRef.current;
      setError("");
      await enqueueSend(async () => {
        try {
          const res = await fetch("/api/swim-vote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle", member, choice }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || !json?.weekend) {
            throw new Error(
              typeof json?.error === "string" ? json.error : SAVE_ERROR
            );
          }
          if (seq === sendSeqRef.current) applyData(json as SwimVoteResponse);
        } catch (e) {
          if (seq === sendSeqRef.current) {
            setError(e instanceof Error && e.message ? e.message : SAVE_ERROR);
            // 화면만 바뀐 상태로 남지 않게 서버의 실제 상태를 다시 읽는다
            void load();
          }
        }
      });
    },
    [enabled, applyData, load, enqueueSend]
  );

  const reset = useCallback(async () => {
    if (!enabled) return;
    const seq = ++sendSeqRef.current;
    setError("");
    await enqueueSend(async () => {
      try {
        const res = await fetch("/api/swim-vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reset" }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.weekend) {
          throw new Error(
            typeof json?.error === "string" ? json.error : RESET_ERROR
          );
        }
        if (seq === sendSeqRef.current) applyData(json as SwimVoteResponse);
      } catch (e) {
        if (seq === sendSeqRef.current) {
          setError(e instanceof Error && e.message ? e.message : RESET_ERROR);
        }
      }
    });
  }, [enabled, applyData, enqueueSend]);

  return { data, loading, error, load, toggle, reset };
}
