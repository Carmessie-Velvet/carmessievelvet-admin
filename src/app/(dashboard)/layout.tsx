import { AppSidebar } from "@/components/layout/AppSidebar";
import { MobileHeader } from "@/components/layout/MobileHeader";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { PanelCountsProvider } from "@/context/panel-counts-context";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <PanelCountsProvider>
        <div className="flex min-h-svh bg-background">
          <AppSidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <MobileHeader />
            <main className="flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10">{children}</main>
          </div>
        </div>
        <MobileTabBar />
      </PanelCountsProvider>
    </AuthGuard>
  );
}
