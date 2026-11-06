import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router';
import { Avatar } from '@/components/Avatar';

import {
  deleteUser,
  getAdminUser,
  restoreUser,
  suspendUser,
  updateUserRole,
  type AdminUser,
} from './api'
import { L } from 'node_modules/vitest/dist/chunks/plugin.d.LRFSN46m';
import { NotFoundPage } from '../public/SystemPages';
import { Icon } from '@/foundations';




export function AdminUserDetail()
{
    const { userId } = useParams<{ userId: string }>();
    const navigate = useNavigate();

    const [user, setUser] = useState<AdminUser | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [pendingRole , setPendingRole] = useState<string>('')
    const [isModalOpen , setModalOpen] = useState<boolean>(false);


    useEffect(() =>
    {
      const fetchuser  = async () =>
      {
        if (!userId) return
        const data = await getAdminUser(userId);
        if (!data)
        {
          setError("User not found");
        }
        if (data)
        {
          setUser(data);
          setPendingRole(data.role);
        }
        setIsLoading(false);
        return data;
      }
      fetchuser();

    }, [userId])


    if (isLoading)
      return <div>Loading user details...</div>

  if (error || !user)
    return <div>User not found!</div>


  return (
  <div className="min-h-screen bg-[var(--surface-sunken)] p-8">
    {/* Account Card (max width 360px) */}
    <div className="max-w-[360px] rounded-xl border border-[var(--line-strong)] bg-white p-5 shadow-sm">
      <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Account</h2>

      {/* Avatar & User Summary */}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--evergreen-100)] text-[16px] font-bold text-[var(--evergreen)]">
          {user.name.charAt(0)}
        </div>
        <div>
          <p className="font-semibold text-[var(--graphite)]">{user.name}</p>
          <p className="text-[12px] text-[var(--muted)]">
            via {user.provider} · last active {user.lastSeenAt}
          </p>
        </div>
      </div>

      {/* Details List */}
      <div className="mt-6 space-y-4 text-[14px]">
        {/* Role Selector Row */}
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
          <span className="text-[var(--muted)]">Role</span>
          <div className='relative inline-flex'>
          <select
            value={pendingRole}
            onChange={(e) => setPendingRole(e.target.value)}
            className="appearance-none  h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-2.5 pr-8 text-[14px] font-medium text-[var(--graphite)] outline-none focus:border-[var(--evergreen)]"
          >
            <option value="Admin">Admin</option>
            <option value="Teacher">Teacher</option>
            <option value="Student">Student</option>
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
            <Icon name="chevronD" size={14} />
          </span>
          </div>
        </div>

        {/* Status Badge Row */}
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
          <span className="text-[var(--muted)]">Status</span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
              user.status === 'Active'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {user.status}
          </span>
        </div>

        {/* User ID Row */}
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
          <span className="text-[var(--muted)]">User ID</span>
          <span className="font-mono text-[12px] text-[var(--muted)]">{user.id}</span>
        </div>
      </div>
    </div>
  </div>
)
}
