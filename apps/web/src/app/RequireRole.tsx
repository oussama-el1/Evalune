import type { PlatformRole } from '@evalune/contracts'
import { useSession } from '@/lib/session'
import { Navigate, Outlet } from 'react-router';


export function RequireRole({ role } : {role:PlatformRole})
{
    const session = useSession();

    if (session.state.status !== 'signed-in')
    {
        return null;
    }
    if (session.state.session.user.role !== role)
        return  <Navigate to="/403" replace />;

    return <Outlet/>
}
