"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { type Profile } from "@/lib/profile";
import { ThemeToggle } from "@/components/ThemeToggle";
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
    <div className="min-h-screen bg-surf-f5f9f7 text-ink-173b34">
      <a href="#inhalt" className="skip-link">
        Zum Inhalt springen
      </a>
      <div className="flex min-h-screen">
        <Sidebar
          active={active}
          onNavigate={setActive}
          name={profile?.traineeName}
          isOwner={isOwner}
        />
        <main id="inhalt" className="min-w-0 flex-1">
          <div className="flex items-center justify-between border-b border-line-e3ebe7 bg-surf-ffffff/85 px-5 py-4 backdrop-blur lg:hidden">
            <Logo name={profile?.traineeName} />
            <ThemeToggle className="flex size-11 items-center justify-center rounded-xl text-ink-5c7c74 [font-size:0] hover:bg-surf-eef5f2 [&>svg]:size-5" />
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
