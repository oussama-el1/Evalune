import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router';


import {
  auditActionLabel,
  deleteUser,
  getAdminUser,
  restoreUser,
  suspendUser,
  updateAdminUser,
  updateUserRole,
  type AdminUser,
} from './api'
import { StatusChip } from './AdminUsersList'
import { NotFoundPage } from '../public/SystemPages';
import { Avatar, Icon } from '@evalune/ui'
import { formatAuditTime } from '@evalune/contracts';

/** "17 December 2026" */
function formatLongDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

function formatSuspensionDate(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(parsed) + ' UTC'
}

interface ToastMessage
{
  tone: 'success' | 'warning' | 'info'
  title: string
  body?: string
}


export function AdminUserDetail()
{
    const { userId } = useParams<{ userId: string }>();
    const navigate = useNavigate();

    const [user, setUser] = useState<AdminUser | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [pendingRole , setPendingRole] = useState<string>('')
    const [isModalOpen , setModalOpen] = useState<boolean>(false);
    const [isSuspendModalOpen , setSuspendModal] = useState<boolean>(false);
    const [suspendComment , setSuspendComment] = useState<string>('');
    const [suspendBtnstate , setsuspendBtn] = useState<boolean>(true);
    const [isDeleteModalOpen , setDeleteModal] = useState<boolean>(false);
    const [deleteConfirmInput , setDeleteConfirmInput] = useState<string>('')
    const [isEditModalOpen, setEditModalOpen] = useState<boolean>(false);
    const [editName, setEditName] = useState<string>('');
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [isActionModelopen , setActionModal] = useState<boolean>(false);
    const actionsMenuRef = useRef<HTMLDivElement>(null);
    const [toast, setToast] = useState<ToastMessage | null>(null)

    async function handleConfirmRole(action : "accept" | 'cancel')
    {
      if (action !== 'accept')
      {
        if (user)
          setPendingRole(user.role);
        setActionError(null);
        setModalOpen(false);
        return;
      }

      if (!userId)
      {
        setPendingRole('')
        setActionError('Missing user ID.');
        setModalOpen(false);
        return;
      }

      try
      {
        setActionError(null);
        const user_patch = await updateUserRole(userId, pendingRole as AdminUser['role']);
        setUser(user_patch);
        setPendingRole(user_patch.role);
        setModalOpen(false);
        setToast({
            tone: 'success',
            title: 'Role changed',
            body: `${user_patch.name} is now a ${user_patch.role}.`,
          })
      }
      catch (err)
      {
        if (user)
          setPendingRole(user.role);
        setModalOpen(false);
        setActionError(err instanceof Error ? err.message : 'Unable to update user role.');
        return;
      }
    }

    async function handleConfirmSuspend()
    {
      if (!user || !userId)
      {
        setActionError('User details are unavailable.');
        setSuspendModal(false);
        return;
      }

      try
      {
        setActionError(null);
        const isSuspended = user.status.toLowerCase() === 'suspended';
        const target = isSuspended
          ? await restoreUser(userId)
          : await suspendUser(userId, suspendComment.trim());

        setUser(target);
        setSuspendComment('');
        setsuspendBtn(true);
        setSuspendModal(false);
        isSuspended ?
        setToast({
              tone: 'success',
              title: 'Account reactivated',
              body: `${target.name} can sign in again immediately.`,
            })
            : setToast({
              tone: 'warning',
              title: 'Account suspended',
              body: `${target.name} has been suspended.`,
            })

      }
      catch (err)
      {
        setSuspendModal(false);
        setActionError(err instanceof Error ? err.message : 'Something went wrong during account update.');
        return;
      }
    }

    async function handleConfirmEdit() {
      if (!userId || !user) return;
      const trimmed = editName.trim();
      if (!trimmed) {
        setActionError('Display name cannot be empty.');
        return;
      }
      try {
        setIsEditing(true);
        setActionError(null);
        const updated = await updateAdminUser(userId, { name: trimmed });
        setUser(updated);
        setEditModalOpen(false);
        setToast({
            tone: 'success',
            title: 'Profile updated',
            body: `Updated name to ${updated.name}.`,
          })
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to update user profile.');
      } finally {
        setIsEditing(false);
      }
    }

    async function handleConfirmDelete() {
      if (!userId || !user)
      {
        setActionError('Something went wrong!');
        setDeleteModal(false);
        return;
      }
      if (!deleteConfirmInput || deleteConfirmInput !== user.email)
      {
        setDeleteConfirmInput('');
        setActionError('Please type the exact user email to confirm deletion.');
        return;
      }

      try
      {
        setActionError(null);
        await deleteUser(userId);
        setDeleteModal(false);
        setDeleteConfirmInput('');
        navigate('/admin/users', {replace : true , state : { toast : { tone : 'success' , title : 'User deleted' , body : `${user.name}'s account was deleted.` } } }  ,); // replace the deleted user link with /admin/user  < -
      }
      catch (err)
      {
        setDeleteModal(false);
        setDeleteConfirmInput('');
        setActionError(err instanceof Error ? err.message : 'Unable to delete user.');
        return;
      }
    }

    useEffect(() => {
        if (!toast)
            return
        const timer = setTimeout(() => setToast(null), 4000)
        return () => clearTimeout(timer)
}, [toast])

    useEffect(() => {
      if (!isActionModelopen) return;

      function handleClickOutside(e: MouseEvent) {
        if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
          setActionModal(false);
        }
      }

      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, [isActionModelopen]);

    useEffect(() => {
      if (!isActionModelopen && !isModalOpen && !isSuspendModalOpen && !isDeleteModalOpen) {
        return;
      }

      function handleKeyDown(e: KeyboardEvent) {
        if (e.key !== 'Escape') return;
        if (isActionModelopen) {
          setActionModal(false);
        }
        if (isModalOpen) {
          if (user) setPendingRole(user.role);
          setActionError(null);
          setModalOpen(false);
        }
        if (isSuspendModalOpen) {
          setSuspendModal(false);
          setSuspendComment('');
          setsuspendBtn(true);
        }
        if (isDeleteModalOpen) {
          setDeleteModal(false);
          setDeleteConfirmInput('');
        }
      }

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, [isActionModelopen, isModalOpen, isSuspendModalOpen, isDeleteModalOpen, user]);

  // fetch user
    useEffect(() =>
    {
      let cancelled = false;

      const fetchuser = async () =>
      {
        if (!userId)
        {
          setError('User not found');
          setIsLoading(false);
          return;
        }

        try
        {
          setIsLoading(true);
          setError(null);
          const data = await getAdminUser(userId);
          if (cancelled) return;
          if (!data)
          {
            setError('User not found');
            return;
          }
          setUser(data);
          setPendingRole(data.role);
        }
        catch (err)
        {
          if (!cancelled)
          {
            setError(err instanceof Error ? err.message : 'Unable to load user details.');
          }
        }
        finally
        {
          if (!cancelled)
          {
            setIsLoading(false);
          }
        }
      };

      fetchuser();

      return () => {
        cancelled = true;
      };
    }, [userId])

    if (isLoading)
    {
      return (
        <div role="status" className="text-[14px] text-[var(--muted)]">
          Loading user details...
        </div>
      );
    }

    if (error || !user)
      return <NotFoundPage />;

    const isSuspended = user?.status?.toLowerCase() === 'suspended'

  return (
    /* 1. Page Background Wrapper */
    <div className="w-full min-w-0">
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
          <div ref={actionsMenuRef} className="relative inline-flex">
  {/* The Trigger Button */}
  <button
    type="button"
    aria-haspopup="menu"
    aria-expanded={isActionModelopen}
    onClick={() => setActionModal((prev) => !prev)}
    className="flex h-10 items-center gap-2 rounded-lg border border-[var(--line-strong)] bg-surface px-3.5 text-[14px] font-medium text-[var(--graphite)] shadow-sm hover:bg-[var(--surface-2)]"
  >
    Actions
    <Icon name="chevronD" size={14} className="text-[var(--muted)]" />
  </button>
  {/* Floating Dropdown Menu */}
  {isActionModelopen && (
    <div
      role="menu"
      className="absolute top-full right-0 mt-1 z-50 min-w-48 rounded-lg border border-[var(--line)] bg-surface py-1 shadow-lg"
    >
      {/* 0. Edit Profile Option */}
      <button
        onClick={() => {
          setActionModal(false)
          setEditName(user.name)
          setEditModalOpen(true)
        }}
        className="flex w-full items-center gap-2.5 px-3 h-9 text-[14px] text-left text-[var(--graphite)] hover:bg-[var(--surface-2)]"
      >
        <Icon name="edit" size={16} className="text-[var(--muted)]" />
        Edit profile
      </button>
      {/* 1. Suspend / Reactivate Option */}
      <button
        onClick={() => {
          setActionModal(false)
          setSuspendModal(true)
        }}
        className="flex w-full items-center gap-2.5 px-3 h-9 text-[14px] text-left text-[var(--graphite)] hover:bg-[var(--surface-2)]"
      >
        <Icon name="lock" size={16} className="text-[var(--muted)]" />
        {isSuspended ? 'Reactivate' : 'Suspend'}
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

      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <span className="flex items-center gap-2.5">
            <Icon name="alert" className="text-[var(--oxide)]" size={16} />
            <span>{actionError}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 text-[var(--muted)] hover:text-[var(--graphite)]"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
      {/* 4. Two-Column Grid */}

    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Memberships & Recent Activity */}
        <div className="space-y-6">
          {/* Memberships & Activity panels will go here */}
      <div className="rounded-xl border border-[var(--line-strong)] bg-surface shadow-sm overflow-hidden">
        {/* Panel Header */}
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Memberships</h2>
          </div>
          {/* Panel Body */}

      {(user.memberships ? user.memberships.length === 0 : user.orgs === '—') ? (
        <div className="p-5 text-[14px] text-[var(--muted)]">
          {user.role.toLowerCase() === 'student'
            ? 'Students are not organization members. They join exams by invitation.'
            : 'No organization memberships.'}
        </div>
      ) : user.role.toLowerCase() === 'student' ? <div className="p-5 text-[14px] text-[var(--muted)]"> 'Students are not organization members. They join exams by invitation.' </div> :
      (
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
              {user.role.toLowerCase() != 'student' &&
              (user.memberships && user.memberships.length > 0
                ? user.memberships.map((membership) => (
                    <tr key={membership.organizationId} className="hover:bg-[var(--surface-2)]">
                      <td className="px-5 py-3 font-medium text-[var(--graphite)]">
                        <Link
                          to={`/admin/organizations/${membership.organizationId}`}
                          className="hover:text-[var(--evergreen)] hover:underline"
                        >
                          {membership.organizationName}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-[var(--muted)]">{membership.role}</td>
                      <td className="px-5 py-3 font-mono text-[var(--graphite)]">
                        {membership.examsCount}
                      </td>
                      <td className="px-5 py-3 text-[var(--muted)]">{membership.since}</td>
                    </tr>
                  ))
                : user.orgs.split(', ').map((org) => (
                    <tr key={org} className="hover:bg-[var(--surface-2)]">
                      <td className="px-5 py-3 font-medium text-[var(--graphite)]">
                        <Link to="/admin/organizations" className="hover:text-[var(--evergreen)] hover:underline">
                          {org}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-[var(--muted)]">—</td>
                      <td className="px-5 py-3 font-mono text-[var(--graphite)]">—</td>
                      <td className="px-5 py-3 text-[var(--muted)]">—</td>
                    </tr>
                  )))}
            </tbody>
          </table>
        </div>
      )}
    </div>
            {/* ─── Recent Activity Panel ─── */}
        <div className="rounded-xl border border-[var(--line-strong)] bg-surface shadow-sm overflow-hidden">
          {/* Panel Header */}
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Recent activity</h2>
          </div>
          {/* Activity Events List */}
          {user.activity && user.activity.length > 0 ? (
            <ul className="divide-y divide-[var(--line)] text-[14px]">
              {user.activity.map((item, idx) => (
                <li key={idx} className="flex items-center gap-6 px-5 py-3.5 hover:bg-[var(--surface-2)]">
                  <span className="shrink-0 font-mono text-[12px] text-[var(--muted)] whitespace-nowrap">{formatAuditTime(item.timestamp)}</span>
                  <span className="text-[var(--graphite)]">{auditActionLabel(item.text)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-5 text-[14px] text-[var(--muted)]">
              No recent activity recorded.
            </p>
          )}
        </div>
        </div>
             {/* RIGHT COLUMN: Holds the Account Card */}
        <div>
          <div className="rounded-xl border border-[var(--line-strong)] bg-surface p-5 shadow-sm">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Account</h2>
            {/* Avatar & User Summary */}
            <div className="mt-4 flex items-center gap-3">
              <Avatar name={user.name} src={user.avatarUrl} size={48} />
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-[var(--graphite)]">{user.name}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditName(user.name)
                      setEditModalOpen(true)
                    }}
                    title="Edit display name"
                    className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--graphite)] hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <Icon name="edit" size={14} />
                  </button>
                </div>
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
                      if (e.target.value !== user.role) setModalOpen(true)
                    }}
                    className="appearance-none h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-2.5 pr-8 text-[14px] font-medium text-[var(--graphite)] outline-none focus:border-[var(--evergreen)]"
                  >
                    <option value="admin">Admin</option>
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                  </select>
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
                    <Icon name="chevronD" size={14} />
                  </span>
                </div>
              </div>
              {/* Status Badge Row */}
              <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                <span className="text-[var(--muted)]">Status</span>
                <StatusChip status={user.status} emailVerified={user.emailVerified} />
              </div>
              <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                <span className="text-[var(--muted)]">Email</span>
                <span className="font-medium text-[var(--graphite)]">{user.emailVerified ? 'Verified' : 'Not verified yet'}</span>
              </div>
              {user.createdAt && (
                <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                  <span className="text-[var(--muted)]">Joined</span>
                  <time dateTime={user.createdAt} className="font-medium text-[var(--graphite)]">{formatLongDate(user.createdAt)}</time>
                </div>
              )}
              {user.status.toLowerCase() === 'suspended' && user.suspendReason && (
                <div className="flex items-start justify-between gap-4 border-t border-[var(--line)] pt-3">
                  <span className="shrink-0 text-[var(--muted)]">Reason</span>
                  <span className="text-right text-[13px] font-medium text-[var(--oxide)]">
                    {user.suspendReason}
                  </span>
                </div>
              )}
              {user.status.toLowerCase() === 'suspended' && user.suspendedAt && (
                <div className="flex items-center justify-between gap-4 border-t border-[var(--line)] pt-3">
                  <span className="shrink-0 text-[var(--muted)]">Suspended</span>
                  <span className="text-right font-mono text-[12px] text-[var(--muted)] tnum">
                    {formatSuspensionDate(user.suspendedAt)}
                  </span>
                </div>
              )}
              {/* User ID Row */}
              <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                <span className="text-[var(--muted)]">User ID</span>
                <span className="font-mono text-[12px] text-[var(--muted)]">{user.id}</span>
              </div>
            </div>
            {/* Suspend / Reactivate Action Button & View audit Button  */}
            <div className="mt-6 border-t border-[var(--line)] pt-4 space-y-2">
                <button
                  onClick={() => setSuspendModal(true)}
                  className="w-full rounded-lg border border-[var(--line-strong)] py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)] transition-colors"
                >
                  {isSuspended ? 'Reactivate account' : 'Suspend account'}
                </button>
                <button
                  onClick={() => navigate(`/admin/audit?q=${encodeURIComponent(user.id)}`)}
                  className="w-full rounded-lg py-2 text-[14px] font-medium text-[var(--evergreen)] hover:text-[var(--evergreen)] hover:bg-[var(--leaf-200)] transition-colors"
                >
                  View audit entries
                </button>
              </div>
          </div>
        </div>
      </div>
      {/* 4.5 Edit Profile Modal */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setEditModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[18px] font-semibold text-[var(--graphite)]">
              Edit user profile
            </h3>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              Update the display name for <strong className="text-[var(--graphite)]">{user.email}</strong>.
            </p>
            <div className="mt-4">
              <label className="block text-[13px] font-medium text-[var(--graphite)]">
                Display name
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirmEdit();
                  }
                }}
                className="mt-1 w-full rounded-lg border border-[var(--line-strong)] px-3 py-2 text-[14px] outline-none focus:border-[var(--evergreen)]"
                placeholder="Full name"
                autoFocus
              />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isEditing || !editName.trim()}
                onClick={() => void handleConfirmEdit()}
                className="rounded-lg bg-[var(--evergreen)] px-4 py-2 text-[14px] font-medium text-on-ever hover:opacity-90 disabled:opacity-50 transition-colors"
              >
                {isEditing ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 5. Role Confirmation Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => handleConfirmRole('cancel')}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[18px] font-semibold text-[var(--graphite)]">
              Change role to {pendingRole.toUpperCase()}?
            </h3>
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {user.name} will become a {pendingRole}.{' '}
              {pendingRole.toLowerCase() === 'student' && 'Their organization memberships will be suspended.'}{' '}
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
                onClick={() => {handleConfirmRole('accept')}}
                className="rounded-lg bg-[var(--evergreen)] px-4 py-2 text-[14px] font-medium text-on-ever hover:opacity-90"
              >
                Change role
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 6. Suspend / Reactivate Confirmation Modal */}
      {isSuspendModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => {
            setSuspendModal(false)
            setSuspendComment('')
            setsuspendBtn(true)
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              className={`text-[18px] font-semibold ${
               isSuspended ? 'text-[var(--leaf)]' : 'text-[var(--oxide)]'
              }`}
            >
              {isSuspended ? 'Reactivate account?' : 'Suspend account?'}
            </h3>
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              {isSuspended
                ? 'They can sign in again immediately and access all platform features.'
                : 'They will be signed out on their next request and cannot sign in. Exams they own stay available to co-owners.'}
            </p>
            {!isSuspended && (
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
                    target.value.trim().length > 3 ? setsuspendBtn(false) : setsuspendBtn(true)
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--line-strong)] px-3 py-2 text-[14px] outline-none focus:border-[var(--evergreen)]"
                />
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => {
                  setSuspendModal(false)
                  setSuspendComment('')
                  setsuspendBtn(true)
                }}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)]"
              >
                Cancel
              </button>
              <button
                disabled={isSuspended ? false : suspendBtnstate}
                onClick={() => handleConfirmSuspend()}
                className={`rounded-lg px-4 py-2 text-[14px] font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSuspended
                    ? 'bg-[var(--evergreen)] text-on-ever hover:opacity-90'
                    : 'bg-[var(--oxide)] text-on-oxide hover:bg-[var(--oxide)]'
                }`}
              >
                {isSuspended ? 'Reactivate' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isDeleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => {
            setDeleteModal(false)
            setDeleteConfirmInput('')
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >

            {/* Danger Title */}
            <h3 className="text-[18px] font-semibold text-[var(--oxide)]">
              Delete this user permanently?
            </h3>
            {/* Description */}
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              This deletes <strong className="text-[var(--graphite)]">{user.name}</strong>&apos;s account, profile, and contacts. Exam records are kept for the owning organization, and their email stays on exam and organization invitations. This cannot be undone.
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
                onClick={() => {setDeleteModal(false); setDeleteConfirmInput('')}}
                className="rounded-lg border border-[var(--line-strong)] px-4 py-2 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--canvas)]"
              >
                Cancel
              </button>
              <button
                disabled={deleteConfirmInput === user.email ? false : true}
                onClick={() => handleConfirmDelete()}
                className="rounded-lg bg-[var(--oxide)] px-4 py-2 text-[14px] font-medium text-on-oxide disabled:cursor-not-allowed disabled:opacity-40 hover:opacity-90"
              >
                Delete user
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Toast Notification Announcement ─────────────────────────────── */}
          {toast && (
            <div className="w-[min(380px,calc(100vw-2rem))] flex items-start gap-3 fixed bottom-6 right-6 z-50 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 shadow-lg animate-in fade-in slide-in-from-bottom-2">
              <div className="mt-0.5">
                {toast.tone === 'success' && <span className="text-[var(--leaf)]"><Icon name="check" size={18} /></span>}
                {toast.tone === 'warning' && <span className="text-[var(--signal-ink)]"><Icon name="alert" size={18} /></span>}
                {toast.tone === 'info' && <span className="text-[var(--ocean)]"><Icon name="info" size={18} /></span>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[var(--graphite)]">{toast.title}</p>
                {toast.body && <p className="mt-0.5 text-[13px] text-[var(--muted)]">{toast.body}</p>}
              </div>
              <button type="button" onClick={() => setToast(null)} className="ml-2 text-[var(--muted)] hover:text-[var(--graphite)]">
                <Icon name="x" size={14} />
              </button>
            </div>
          )}
    </div>
  )
}
