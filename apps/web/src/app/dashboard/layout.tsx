export default function DashboardLayout({ children, picker }: LayoutProps<"/dashboard">) {
  return (
    <>
      {children}
      {picker}
    </>
  );
}
