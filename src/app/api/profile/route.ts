import { NextResponse } from "next/server";
import { getSession, hashPin, isPinResetRequired, verifyPin } from "@/lib/auth";
import { ANIMALS } from "@/lib/constants";
import { db, toPublicUser } from "@/lib/db";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const mbti =
      typeof body.mbti === "string" ? body.mbti.trim().toUpperCase() : "";
    const age = typeof body.age === "string" ? body.age.trim() : "";
    const favorite_pool =
      typeof body.favorite_pool === "string" ? body.favorite_pool.trim() : "";
    const current_obsession =
      typeof body.current_obsession === "string" ? body.current_obsession.trim() : "";
    const goal_2027 =
      typeof body.goal_2027 === "string" ? body.goal_2027.trim() : "";
    const requestedNickname =
      typeof body.nickname === "string" ? body.nickname.trim() : "";
    const requestedEmoji =
      typeof body.nickname_emoji === "string" ? body.nickname_emoji.trim() : "";

    if (!mbti || !age || !favorite_pool || !current_obsession || !goal_2027) {
      return NextResponse.json(
        { error: "모든 프로필 항목(MBTI, 출생연도, 최애 수영장, 요즘 빠진 것, 2027 목표)을 입력해 주세요!" },
        { status: 400 }
      );
    }

    const existingUser = await db.getUserById(session.userId);
    if (!existingUser) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    let finalNickname: string | undefined = undefined;
    let finalNicknameEmoji: string | undefined = undefined;
    let shouldLockNickname = false;

    if (!existingUser.nickname_locked) {
      const nextNick = requestedNickname || existingUser.nickname;
      if (nextNick.length < 2 || nextNick.length > 14) {
        return NextResponse.json(
          { error: "익명 닉네임은 2~14자로 입력해 주세요." },
          { status: 400 }
        );
      }

      const allUsers = await db.getAllUsers();
      const duplicate = allUsers.some(
        (u) =>
          u.id !== existingUser.id &&
          u.nickname.trim().toLowerCase() === nextNick.toLowerCase()
      );
      if (duplicate) {
        return NextResponse.json(
          { error: "이미 다른 멤버가 사용 중인 익명 닉네임이에요! 다른 닉네임을 입력해 주세요." },
          { status: 409 }
        );
      }

      finalNickname = nextNick;
      const matchedAnimal = ANIMALS.find((a) => nextNick.includes(a.name));
      finalNicknameEmoji =
        requestedEmoji || matchedAnimal?.emoji || existingUser.nickname_emoji;
      shouldLockNickname = true;
    } else if (
      requestedNickname &&
      requestedNickname !== existingUser.nickname
    ) {
      return NextResponse.json(
        { error: "확정된 익명 닉네임은 변경할 수 없어요!" },
        { status: 403 }
      );
    }

    const updated = await db.updateUserProfile(session.userId, {
      mbti,
      age,
      favorite_pool,
      current_obsession,
      goal_2027,
      nickname: finalNickname,
      nickname_emoji: finalNicknameEmoji,
      lockNickname: shouldLockNickname,
    });

    if (!updated) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    return NextResponse.json({ user: toPublicUser(updated) });
  } catch (err) {
    console.error("POST /api/profile error:", err);
    return NextResponse.json(
      { error: "프로필 저장 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const body = await req.json();
    const currentPin = typeof body.currentPin === "string" ? body.currentPin.trim() : "";
    const newPin = typeof body.newPin === "string" ? body.newPin.trim() : "";
    const confirmNewPin =
      typeof body.confirmNewPin === "string" ? body.confirmNewPin.trim() : "";

    if (!/^\d{4}$/.test(newPin)) {
      return NextResponse.json(
        { error: "새 비밀번호는 숫자 4자리여야 합니다." },
        { status: 400 }
      );
    }
    if (newPin !== confirmNewPin) {
      return NextResponse.json(
        { error: "새 비밀번호 확인이 일치하지 않습니다." },
        { status: 400 }
      );
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "사용자를 찾을 수 없습니다." }, { status: 404 });
    }

    const forcedReset = isPinResetRequired(user.pin_hash);
    if (forcedReset) {
      if (newPin === "0000") {
        return NextResponse.json(
          { error: "임시 비밀번호(0000) 외의 숫자 4자리를 설정해 주세요!" },
          { status: 400 }
        );
      }
    } else if (!verifyPin(currentPin, user.pin_hash)) {
      return NextResponse.json(
        { error: "현재 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const nextHash = hashPin(newPin);
    await db.updateUserPin(user.id, nextHash);
    return NextResponse.json({
      ok: true,
      user: toPublicUser({ ...user, pin_hash: nextHash }),
    });
  } catch (err) {
    console.error("PATCH /api/profile error:", err);
    return NextResponse.json(
      { error: "비밀번호 변경 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
