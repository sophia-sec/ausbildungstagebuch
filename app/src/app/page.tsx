"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { type Profile } from "@/lib/profile";
import { ViewId, Logo, Sidebar, MobileNav } from "@/components/Chrome";
import { DayView } from "@/components/DayView";
import { WeeksView } from "@/components/WeeksView";
import { SettingsView } from "@/components/SettingsView";

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function Page() {
  const [active, setActive] = useState<ViewId>("today");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [jumpToDate, setJumpToDate] = useState<string | null>(null);
  const { data: session } = useSession();
  const isOwner = session?.user?.isOwner ?? false;
  const isReader = session?.user?.isReader ?? false;

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => res.json())
      .then((data) => setProfile(data.profile))
      .catch(() => setProfile(null));
  }, []);

  function handleJumpToDay(date: string) {
    setJumpToDate(date);
    setActive("today");
  }

  const view = useMemo(() => {
    if (active === "weeks")
      return (
        <WeeksView
          onJumpToDay={handleJumpToDay}
          isOwner={isOwner}
          isReader={isReader}
          profile={profile}
        />
      );
    if (active === "settings")
      return <SettingsView profile={profile} onSaved={setProfile} isOwner={isOwner} />;
    return <DayView profile={profile} initialDate={jumpToDate} isOwner={isOwner} />;
  }, [active, profile, jumpToDate, isOwner, isReader]);

  return (
    <div className="min-h-screen bg-[#f5f9f7] text-[#173b34]">
      <div className="flex min-h-screen">
        <Sidebar
          active={active}
          onNavigate={setActive}
          name={profile?.traineeName}
          isOwner={isOwner}
        />
        <main className="min-w-0 flex-1">
          <div className="border-b border-[#e3ebe7] bg-white/85 px-5 py-4 backdrop-blur lg:hidden">
            <Logo name={profile?.traineeName} />
          </div>
          <div className="mx-auto max-w-[1120px] px-5 py-8 pb-24 sm:px-8 lg:px-12 lg:py-12 lg:pb-12">
            {view}
          </div>
        </main>
      </div>
      <MobileNav active={active} onNavigate={setActive} />
    </div>
  );
}
