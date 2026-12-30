import { CardSkeleton, TabsSkeleton, TeacherShellSkeleton, TitleSkeleton } from "@/components/loading/shells";

export default function AppsSettingsLoading() {
  return (
    <TeacherShellSkeleton label="Loading connected apps">
      <TitleSkeleton />
      <TabsSkeleton />
      <div className="flex max-w-[1120px] flex-col gap-[18px]">
        <CardSkeleton className="h-[420px]" rows={5} />
        <CardSkeleton className="h-[160px]" rows={2} />
      </div>
    </TeacherShellSkeleton>
  );
}
