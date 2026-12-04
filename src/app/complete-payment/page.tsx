import CompletePaymentClient from './CompletePaymentClient';

export const dynamic = 'force-dynamic';

export default async function CompletePaymentPage({
  searchParams,
}: {
  searchParams?: Promise<{ t?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const token = params?.t || '';

  return (
    <div className="min-h-screen bg-app text-body flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/imperal-logo-full-white.svg" alt="Imperal Cloud" className="w-40 h-auto mx-auto mb-5" />
        </div>
        <CompletePaymentClient token={token} />
      </div>
    </div>
  );
}
