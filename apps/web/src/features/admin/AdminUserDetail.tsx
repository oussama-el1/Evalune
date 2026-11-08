import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router';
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
    const [suspendComment , setSuspendComment] = useState<string | undefined >(undefined);
    const [suspendBtnstate , setsuspendBtn] = useState<boolean>(true);
    const [isDeleteModalOpen , setDeleteModal] = useState<boolean>(false);
    const [deleteConfirmInput , setDeleteConfirmInput] = useState<string | undefined>(undefined)
    const [isActionModelopen , setActionModal] = useState<boolean>(false);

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
          target = await suspendUser(userId! , suspendComment!);
          setSuspendComment(undefined);
          setsuspendBtn(true);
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
    async function handleConfirmDelete() {
      if (!userId || !user )
         {
            setError("Something went wrong !")
            return;
         }
         if (!deleteConfirmInput || deleteConfirmInput !== user.email)
            {
              setDeleteConfirmInput(undefined);
              setError("Please confirm the delete process !");
              return;
            }
          await deleteUser(userId);
          setUser(user);
          setDeleteModal(false);
          setDeleteConfirmInput(undefined);
          navigate('/admin/users');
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
    /* 1. Page Background Wrapper */
    <div className="min-h-screen bg-[var(--canvas)] p-8">
      {/* 2. Full-Width Header */}
      <header className="mb-6">
        <nav aria-label="user_page_info" className="mb-3 flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
          <Link to="/admin/users" className="hover:text-[var(--graphite)] underline-offset-2 hover:underline">
            Users
          </Link>
          <Icon name="chevronR" size={12} />
          <span className="font-medium text-[var(--graphite)]">{user.name}</span>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.015em] text-[var(--graphite)]">
              {user.name}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--muted)]">{user.email}</p>
          </div>
          <div className="relative inline-flex">
  {/* The Trigger Button */}
  <button
    onClick={() => setActionModal((prev) => !prev)}
    className="flex h-10 items-center gap-2 rounded-lg border border-[var(--line-strong)] bg-white px-3.5 text-[14px] font-medium text-[var(--graphite)] shadow-sm hover:bg-[var(--surface-sunken)]"
  >
    Actions
    <Icon name="chevronD" size={14} className="text-[var(--muted)]" />
  </button>
  {/* Floating Dropdown Menu */}
  {isActionModelopen && (
    <div
      role="menu"
      className="absolute top-full right-0 mt-1 z-50 min-w-48 rounded-lg border border-[var(--line)] bg-white py-1 shadow-lg"
    >
      {/* 1. Suspend / Reactivate Option */}
      <button
        onClick={() => {
          setActionModal(false)
          setSuspendModal(true)
        }}
        className="flex w-full items-center gap-2.5 px-3 h-9 text-[14px] text-left text-[var(--graphite)] hover:bg-[var(--surface-2)]"
      >
        <Icon name="lock" size={16} className="text-[var(--muted)]" />
        {user.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
      </button>
      {/* 2. Delete User Option (Danger Red) */}
      <button
        onClick={() => {
          setActionModal(false)
          setDeleteModal(true)
        }}
        className="flex w-full items-center gap-2.5 px-3 h-9 text-[14px] text-left text-[var(--oxide)] hover:bg-[var(--oxide-100)]/40"
      >
        <Icon name="trash" size={16} className="text-[var(--oxide)]" />
        Delete user
      </button>
    </div>
  )}
</div>
        </div>
      </header>
      {/* 3. Full-Width Notice Banner */}
      <div className="mb-6 flex gap-3 rounded-lg border border-[var(--ocean)]/30 bg-[var(--ocean-100)]/60 px-4 py-3">
        <Icon name="info" className="mt-0.5 text-[var(--ocean)]" size={16} />
        <div>
          <p className="font-semibold text-[var(--graphite)]">
            Changes apply on next page load
          </p>
          <p className="mt-0.5 text-[14px] text-[var(--ink-2)]">
            Role and status changes take effect the next time this user loads a page or refreshes their session. Active exam attempts are not interrupted.
          </p>
        </div>
      </div>
      {/* 4. Two-Column Grid */}

    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Memberships & Recent Activity */}
        <div className="space-y-6">
          {/* Memberships & Activity panels will go here */}
      <div className="rounded-xl border border-[var(--line-strong)] bg-white shadow-sm overflow-hidden">
        {/* Panel Header */}
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Memberships</h2>
          </div>
          {/* Panel Body */}
      {user.orgs === '—' ? (
        /* For Students: informative note */
        <div className="p-5 text-[14px] text-[var(--muted)]">
          Students are not organization members. They join exams by invitation.
        </div>
      ) : (
        /* For Teachers: table of universities/orgs */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <th className="px-5 py-3">Organization</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3 font-mono">Exams</th>
                <th className="px-5 py-3">Since</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {user.orgs.split(', ').map((org, i) => (
                <tr key={org} className="hover:bg-[var(--surface-2)]">
                  <td className="px-5 py-3 font-medium text-[var(--graphite)]">
                    <Link to="/admin/organizations" className="hover:text-[var(--evergreen)] hover:underline">
                      {org}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-[var(--muted)]">{i === 0 ? 'Owner' : 'Member'}</td>
                  <td className="px-5 py-3 font-mono text-[var(--graphite)]">{i === 0 ? 8 : 3}</td> {/* =====> dont forget to modify these static values according to the api.*/ }
                  <td className="px-5 py-3 text-[var(--muted)]">Jan 2026</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
            {/* ─── Recent Activity Panel ─── */}
        <div className="rounded-xl border border-[var(--line-strong)] bg-white shadow-sm overflow-hidden">
          {/* Panel Header */}
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Recent activity</h2>
          </div>
          {/* Activity Events List */}
          <ul className="divide-y divide-[var(--line)] text-[14px]">
            {(user.activity && user.activity.length > 0
              ? user.activity
              : [
                  { timestamp: user.lastSeenAt, text: `Signed in with ${user.provider}` },
                  { timestamp: 'Recently', text: 'Active on platform' },
                ]
            ).map((item, idx) => (
              <li key={idx} className="flex items-center gap-6 px-5 py-3.5 hover:bg-[var(--surface-2)]">
                <span className="w-24 font-mono text-[12px] text-[var(--muted)]">{item.timestamp}</span>
                <span className="text-[var(--graphite)]">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
        </div>
             {/* RIGHT COLUMN: Holds the Account Card */}
        <div>
          <div className="rounded-xl border border-[var(--line-strong)] bg-white p-5 shadow-sm">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Account</h2>
            {/* Avatar & User Summary */}
            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--evergreen-100)] text-[16px] font-bold text-[var(--evergreen)]">
                <Avatar name={user.name} size={28}/>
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
                <div className="relative inline-flex">
                  <select
                    value={pendingRole}
                    onChange={(e) => {
                      setPendingRole(e.target.value)
                      if (e.target.value !== pendingRole) setModalOpen(true)
                    }}
                    className="appearance-none h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-2.5 pr-8 text-[14px] font-medium text-[var(--graphite)] outline-none focus:border-[var(--evergreen)]"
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
            {/* Suspend / Reactivate Action Button */}
            <div className="mt-6 border-t border-[var(--line)] pt-4 space-y-2">
                <button
                  onClick={() => setSuspendModal(true)}
                  className="w-full rounded-lg border border-[var(--line-strong)] py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)] transition-colors"
                >
                  {user.status === 'Suspended' ? 'Reactivate account' : 'Suspend account'}
                </button>
                <button
                  onClick={() => navigate('/admin/audit')}
                  className="w-full rounded-lg py-2 text-[14px] font-medium text-[var(--evergreen)] hover:text-[var(--evergreen)] hover:bg-[var(--leaf-200)] transition-colors"
                >
                  View audit entries
                </button>
              </div>
          </div>
        </div>
      </div>
      {/* 5. Role Confirmation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-[18px] font-semibold text-[var(--graphite)]">
              Change role to {pendingRole}?
            </h3>
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {user.name} will become a {pendingRole}.{' '}
              {pendingRole === 'Student' && 'Their organization memberships will be suspended.'}{' '}
              The change applies on their next page load.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => handleConfirmRole('cancel')}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)] transition-colors"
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
      )}
      {/* 6. Suspend / Reactivate Confirmation Modal */}
      {isSuspendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3
              className={`text-[18px] font-semibold ${
                user.status === 'Suspended' ? 'text-[var(--leaf)]' : 'text-[var(--oxide)]'
              }`}
            >
              {user.status === 'Suspended' ? 'Reactivate account?' : 'Suspend account?'}
            </h3>
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {user.status === 'Suspended'
                ? 'They can sign in again immediately and access all platform features.'
                : 'They will be signed out on their next request and cannot sign in. Exams they own stay available to co-owners.'}
            </p>
            {user.status !== 'Suspended' && (
              <div className="mt-4">
                <label className="block text-[13px] font-medium text-[var(--graphite)]">
                  Reason for suspension
                </label>
                <input
                  type="text"
                  placeholder="e.g. Policy violation, security review"
                  value={suspendComment}
                  onChange={({ target }) => {
                    setSuspendComment(target.value)
                    target.value.length > 3 ? setsuspendBtn(false) : setsuspendBtn(true)
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--line-strong)] px-3 py-2 text-[14px] outline-none focus:border-[var(--evergreen)]"
                />
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setSuspendModal(false)}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)]"
              >
                Cancel
              </button>
              <button
                disabled={user.status === 'Suspended' ? false : suspendBtnstate}
                onClick={() => handleConfirmSuspend()}
                className={`rounded-lg px-4 py-2 text-[14px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  user.status === 'Suspended'
                    ? 'bg-[var(--evergreen)] hover:opacity-90'
                    : 'bg-[var(--oxide)] hover:bg-[var(--oxide)]'
                }`}
              >
                {user.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">

            {/* Danger Title */}
            <h3 className="text-[18px] font-semibold text-[var(--oxide)]">
              Delete this user permanently?
            </h3>
            {/* Description */}
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              This deletes <strong className="text-[var(--graphite)]">{user.name}</strong>&apos;s account, profile, and contacts. Exam attempts are anonymised and kept for the owning organization. This cannot be undone.
            </p>
            {/* Type-to-Confirm Field */}
            <div className="mt-4">
              <label className="block text-[13px] text-[var(--muted)]">
                Type <strong className="text-[var(--graphite)]">{user.email}</strong> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmInput}
                onChange={({target}) => {setDeleteConfirmInput(target.value);}}
                className="mt-1.5 w-full rounded-lg border border-[var(--line-strong)] px-3 py-2 text-[14px] outline-none focus:border-[var(--oxide)]"
              />
            </div>
            {/* Action Buttons */}
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => {setDeleteModal(false); setDeleteConfirmInput(undefined)}}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)]"
              >
                Cancel
              </button>
              <button
                disabled={deleteConfirmInput === user.email ? false : true}
                onClick={() => handleConfirmDelete()}
                className="rounded-lg bg-[var(--oxide)] px-4 py-2 text-[14px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 hover:opacity-90"
              >
                Delete user
              </button>
            </div>
          </div>
        </div>
      )
      }
    </div>
  )
}
