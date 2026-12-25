export default function YulelogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] overflow-hidden bg-[#090503] text-amber-50">
      {children}
    </div>
  );
}
