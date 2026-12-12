interface TabPlaceholderProps {
  title: string;
  description: string;
}

export function TabPlaceholder({ title, description }: TabPlaceholderProps) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="w-full rounded-2xl border border-green-100 bg-green-50/60 p-8">
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          {title}
        </h1>
        <p className="mt-2 text-sm text-green-800/80">{description}</p>
      </div>
    </section>
  );
}
