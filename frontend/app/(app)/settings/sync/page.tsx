import { redirect } from 'next/navigation';
import { getProfile } from '@/app/lib/auth';
import PageHeader from '../../_components/ui/PageHeader';
import SyncPanel from './SyncPanel';
export default async function SyncPage(){
 const profile=await getProfile();if(profile?.role!=='admin')redirect('/dashboard');
 return <div className="space-y-6"><PageHeader eyebrow="Administration" title="Production sync" description="Keep working offline. Connect this computer to share records when internet is available."/><SyncPanel desktop={process.env.DESKTOP_MODE==='1'}/></div>;
}
