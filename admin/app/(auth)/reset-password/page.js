import { Suspense } from 'react';
import { ResetForm } from './reset-form';

export const metadata = { title: 'Reset password' };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-center font-serif text-2xl text-brand-deep">Choose a new password</h1>
      <Suspense>
        <ResetForm />
      </Suspense>
    </>
  );
}
