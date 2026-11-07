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
    const [isSuspendModalOpen , setSuspendModal] = useState<boolean>(false);
    const [SuspendComment , setSuspendComment] = useState<string>('');


    async function handleConfirmRole(action : "accept" | 'cancel')
    {
      if (action === 'accept')
        {
          if (!userId)
            return ;
          const user_patch = await updateUserRole(userId, pendingRole as AdminUser['role']);
          if (!user_patch)
            {
              setError("Something wrong !")
              return;
            }
          setModalOpen(false);
          setUser(user_patch);
        }
        else
        {
          if (user)
            setPendingRole(user.role)
          setModalOpen(false);
        }

    }

    async function handleConfirmSuspend()
    {
      if (!user || !userId)
          return;
      let target;
      if (user.status.toLowerCase() !== 'suspended')
      {
          target = await suspendUser(userId! , SuspendComment);
      }
      else
      {
          target = await restoreUser(userId!);
      }
      if (!target)
      {
        setError('Something went wrong during user suspension !');
        return;
      }
      setUser(target);
      setSuspendModal(false);
    }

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
          <Avatar name={user.name}></Avatar>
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
            onChange={(e) => {setPendingRole(e.target.value); {if (e.target.value != pendingRole ) setModalOpen(true)}}}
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
      </div> {/* ─── Suspend / Reactivate Action Button ─── */}
      <div className="mt-6 border-t border-[var(--line)] pt-4">
        <button
          onClick={() => setSuspendModal(true)}
          className="w-full rounded-lg border border-[var(--line-strong)] py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-sunken)]"
        >
          {user.status === 'Suspended' ? 'Reactivate account' : 'Suspend account'}
        </button>
      </div>
    </div>
    { isModalOpen && (
          /* Dark full-screen backdrop overlay */
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            {/* White modal card */}
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-[18px] font-semibold text-[var(--graphite)]">
          Change role to {pendingRole}?
        </h3>
        <p className="mt-2 text-[14px] text-[var(--muted)]">
          {user.name} will become a {pendingRole}.{' '}
          {pendingRole === 'Student' && 'Their organization memberships will be suspended.'}{' '}
          The change applies on their next page load.
        </p>
        {/* Action Buttons */}
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => handleConfirmRole('cancel')}
            className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-sunken)]"
          >
            Cancel
          </button>
          <button
            onClick={() => handleConfirmRole('accept')}
            className="rounded-lg bg-[var(--evergreen)] px-4 py-2 text-[14px] font-medium text-white hover:opacity-90"
          >
            Change role
          </button>
        </div>
      </div>
    </div>
    )
  }

      {/* ─── Suspend / Reactivate Confirmation Modal ─── */}
      {
        isSuspendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">

            {/* Dynamic Title */}
            <h3 className="text-[18px] font-semibold text-[var(--graphite)]">
              {user.status === 'Suspended' ? 'Reactivate account?' : 'Suspend account?'}
            </h3>

            {/* Description */}
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {user.status === 'Suspended'
                ? 'They can sign in again immediately and access all platform features.'
                : 'They will be signed out on their next request and cannot sign in. Exams they own stay available to co-owners.'}
            </p>

            {/* Reason Input Box (Only shown when suspending an active user) */}
            {user.status !== 'Suspended' && (
              <div className="mt-4">
                <label className="block text-[13px] font-medium text-[var(--graphite)]">
                  Reason for suspension
                </label>
                <input
                  type="text"
                  placeholder="e.g. Policy violation, security review"
                  value={SuspendComment}
                  onChange={({target}) => setSuspendComment(target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--line-strong)] px-3 py-2 text-[14px] outline-none focus:border-[var(--evergreen)]"
                />
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={(e) => setSuspendModal(false)}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-sunken)]"
              >
                Cancel
              </button>

              <button
                  onClick={() => handleConfirmSuspend()}
                className={`rounded-lg px-4 py-2 text-[14px] font-medium text-white ${
                  user.status === 'Suspended'
                    ? 'bg-[var(--evergreen)] hover:opacity-90'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {user.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
  </div>
)
}
