import crypto from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/db";
import { isTestAccountName, testModeWriteBlocked } from "@/lib/testMode";

const BUCKET = "board-images";
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }

    if (isTestAccountName(session.name)) {
      return testModeWriteBlocked();
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "사진 파일이 필요합니다." }, { status: 400 });
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "JPG, PNG, WEBP, GIF 사진 파일만 첨부할 수 있어요." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "사진 용량은 5MB 이하로 올려주세요." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (isSupabaseConfigured()) {
      const sb = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } }
      );

      // Random UUID filename only — never exposes user identity or original filename
      const filePath = `${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await sb.storage
        .from(BUCKET)
        .upload(filePath, buffer, {
          contentType: file.type,
          cacheControl: "31536000",
          upsert: false,
        });

      if (uploadError) {
        console.error("Supabase storage upload error:", uploadError);
        return NextResponse.json(
          { error: "사진 업로드에 실패했습니다. 잠시 후 다시 시도해 주세요." },
          { status: 500 }
        );
      }

      const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(filePath);
      return NextResponse.json({ url: pub.publicUrl });
    }

    // Local preview fallback (no Supabase configured)
    const dataUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
    return NextResponse.json({ url: dataUrl });
  } catch (err) {
    console.error("POST /api/upload error:", err);
    return NextResponse.json(
      { error: "사진 업로드 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
