import { Suspense } from 'react';
import { StaffLogin } from './staff-login';

export const metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <Suspense>
      <StaffLogin />
    </Suspense>
  );
}
