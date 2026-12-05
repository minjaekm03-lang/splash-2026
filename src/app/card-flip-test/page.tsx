import { FlipMemberCard } from "@/components/FlipMemberCard";
import type { MemberCardData } from "@/lib/types";

const mock: MemberCardData = {
  name: "테스트",
  registered: true,
  profile_completed: true,
  mbti: "ENFP",
  age: "34",
  favorite_pool: "광안리 해수욕장",
  current_obsession: "러닝 크루",
  goal_2027: "풀코스 완주",
  card_theme: 0,
  is_admin: false,
};

export default function CardFlipTestPage() {
  return (
    <main className="min-h-screen bg-[#0B0B0F] p-6 flex flex-col gap-6 items-center">
      <h1 className="text-white text-xl font-bold">card flip test</h1>
      <div className="w-[300px]">
        <FlipMemberCard member={mock} isMe={false} />
      </div>
      <div className="w-[300px]">
        <FlipMemberCard member={mock} isMe={false} forceFlipped />
      </div>
    </main>
  );
}
