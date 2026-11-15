import { redirect } from 'next/navigation';

export default function OldSimulationsRedirect() {
  redirect('/user-setup');
}
