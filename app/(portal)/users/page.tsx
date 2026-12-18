'use client'

import * as React from 'react'
import {
  Plus,
  Lock,
  Unlock,
  RefreshCw,
  Trash2,
  ShieldCheck,
  KeyRound,
  X,
  User as UserIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { isStaffRole, STAFF_ROLES, type StaffRole } from '@/lib/staff-roles'
import { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/shared/DataTable'
import {
  PageHeader,
  Button,
  Input,
  Label,
  Select,
  StatusChip,
  ConfirmDialog,
} from '@/components/ui'

type User = {
  id: number
  username: string
  email: string | null
  role: StaffRole
  mustChangePassword: boolean
  isLocked: boolean
  createdAt: string
  staff: { name: string } | null
}

export default function UsersPage() {
  const [users, setUsers] = React.useState<User[]>([])
  const [total, setTotal] = React.useState(0)
  const [roleFilter, setRoleFilter] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [showCreate, setShowCreate] = React.useState(false)

  // Create form state
  const [newUsername, setNewUsername] = React.useState('')
  const [newRole, setNewRole] = React.useState<StaffRole>('teacher')
  const [newPassword, setNewPassword] = React.useState('')
  const [creating, setCreating] = React.useState(false)

  // Reset password modal state
  const [resetTargetUser, setResetTargetUser] = React.useState<User | null>(null)
  const [resetPasswordVal, setResetPasswordVal] = React.useState('')
  const [resetting, setResetting] = React.useState(false)

  // Confirm delete dialog state
  const [confirmDeleteUser, setConfirmDeleteUser] = React.useState<User | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const loadUsers = React.useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (roleFilter) params.set('role', roleFilter)
      const res = await fetch(`/api/users?${params}`)
      const data = await res.json()
      setUsers(data.users ?? [])
      setTotal(data.total ?? 0)
    } catch {
      toast.error('Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [roleFilter])

  React.useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const closeCreate = () => {
    setShowCreate(false)
    setNewPassword('')
  }

  const closeReset = () => {
    setResetTargetUser(null)
    setResetPasswordVal('')
  }

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername, role: newRole, temporaryPassword: newPassword }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(typeof data.error === 'string' ? data.error : data.error?.temporaryPassword?.[0] ?? 'Check the username and temporary password.')
        return
      }
      toast.success(`User "${newUsername}" created`)
      closeCreate()
      setNewUsername('')
      setNewRole('teacher')
      loadUsers()
    } catch {
      toast.error('Error creating user')
    } finally {
      setCreating(false)
    }
  }

  const action = async (id: number, act: string, extra?: Record<string, string>) => {
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: act, ...extra }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(typeof data.error === 'string' ? data.error : data.error?.newPassword?.[0] ?? 'Action failed')
        return
      }
      toast.success(
        act === 'lock'
          ? 'Account locked'
          : act === 'unlock'
          ? 'Account unlocked'
          : act === 'reset-password'
          ? 'Password reset successfully'
          : 'User deleted'
      )
      loadUsers()
    } catch {
      toast.error('Error updating user')
    }
  }

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteUser) return
    setDeleting(true)
    await action(confirmDeleteUser.id, 'delete')
    setDeleting(false)
    setConfirmDeleteUser(null)
  }

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTargetUser || resetPasswordVal.length < 8) {
      toast.error('Password must be at least 8 characters')
      return
    }
    setResetting(true)
    await action(resetTargetUser.id, 'reset-password', { newPassword: resetPasswordVal })
    setResetting(false)
    closeReset()
  }

  const columns: ColumnDef<User>[] = [
    {
      accessorKey: 'username',
      header: 'User Account',
      cell: ({ row }) => (
        <div>
          <p className="font-heading font-semibold text-foreground">{row.original.username}</p>
          {row.original.staff && (
            <p className="text-xs text-secondary mt-0.5">{row.original.staff.name}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => <StatusChip status={row.original.role} />,
    },
    {
      id: 'status',
      header: 'Account Status',
      cell: ({ row }) => {
        const u = row.original
        return (
          <div className="flex flex-col gap-1 items-start">
            <StatusChip
              status={u.isLocked ? 'locked' : 'active'}
              label={u.isLocked ? 'Locked' : 'Active'}
            />
            {u.mustChangePassword && (
              <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                Password change required
              </span>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: 'createdAt',
      header: 'Created On',
      cell: ({ row }) => (
        <span className="tabular-nums text-secondary text-xs">
          {new Date(row.original.createdAt).toLocaleDateString('en-PK', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const u = row.original
        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              onClick={() => {
                setResetTargetUser(u)
                setResetPasswordVal('')
              }}
              title="Reset temporary password"
              className="p-2 rounded-[8px] hover:bg-primary-tint text-secondary hover:text-primary transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {u.isLocked ? (
              <button
                onClick={() => action(u.id, 'unlock')}
                title="Unlock account"
                className="p-2 rounded-[8px] hover:bg-emerald-50 text-emerald-600 transition-colors cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => action(u.id, 'lock')}
                title="Lock account"
                className="p-2 rounded-[8px] hover:bg-amber-50 text-amber-600 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setConfirmDeleteUser(u)}
              title="Delete user account"
              className="p-2 rounded-[8px] hover:bg-rose-50 text-rose-600 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description={`${total} staff account${total !== 1 ? 's' : ''}`}
        icon={ShieldCheck}
        actions={
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Create User
          </Button>
        }
      />

      {/* Main Users DataTable */}
      <DataTable
        columns={columns}
        data={users}
        isLoading={loading}
        searchKey="username"
        searchPlaceholder="Filter username or role..."
        emptyTitle="No users found"
        emptyDescription="There are no user accounts matching your criteria."
        filterSlot={
          <div className="w-44">
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-10 text-xs"
            >
              <option value="">All Roles</option>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r.charAt(0).toUpperCase() + r.slice(1)}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {/* Create User Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card border border-border shadow-float w-full max-w-md p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-foreground">Create New User</h2>
              <button
                onClick={closeCreate}
                className="p-1 rounded text-secondary hover:text-foreground hover:bg-muted/30 transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={createUser} className="space-y-4">
              <div>
                <Label htmlFor="create-username" required>Username</Label>
                <Input
                  id="create-username"
                  required
                  minLength={3}
                  maxLength={60}
                  leadingIcon={UserIcon}
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. mr.ali.teacher"
                />
              </div>

              <div>
                <Label htmlFor="create-role" required>Assigned Role</Label>
                <Select
                  id="create-role"
                  value={newRole}
                  onChange={(e) => {
                    if (isStaffRole(e.target.value)) setNewRole(e.target.value)
                  }}
                >
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="create-password" required>Temporary Password</Label>
                <Input
                  id="create-password"
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  leadingIcon={KeyRound}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                />
                <p className="text-caption text-secondary mt-1.5">
                  User will be forced to change this on their first login.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeCreate}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={creating}
                >
                  Create User
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-card rounded-card border border-border shadow-float w-full max-w-md p-6 animate-in zoom-in-95 duration-150" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-border">
              <div>
                <h2 className="font-heading text-lg font-bold text-foreground">Reset Password</h2>
                <p className="text-xs text-secondary mt-0.5">
                  Set new temporary password for <strong className="text-foreground">{resetTargetUser.username}</strong>
                </p>
              </div>
              <button
                onClick={closeReset}
                className="p-1 rounded text-secondary hover:text-foreground hover:bg-muted/30 transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <Label htmlFor="reset-new-password" required>New Temporary Password</Label>
                <Input
                  id="reset-new-password"
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  leadingIcon={KeyRound}
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder="Min. 8 characters"
                />
                <p className="text-caption text-secondary mt-1.5">
                  The user will be required to change this upon next sign-in.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeReset}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={resetting}
                >
                  Save New Password
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirm Dialog */}
      <ConfirmDialog
        open={!!confirmDeleteUser}
        title="Delete User Account"
        description={`Are you sure you want to permanently delete user account "${confirmDeleteUser?.username}"? This action cannot be undone.`}
        confirmText="Delete User"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDeleteUser(null)}
      />
    </div>
  )
}
