'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
	Building2,
	Calendar,
	Users,
	Shield,
	AlertCircle,
	AlertTriangle,
	Trash2,
	UserCog,
	ArrowLeft,
	Pencil,
	Receipt,
	Wallet,
	Tag,
	LogOut,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { EditOrganizationDialog } from './edit-organization-dialog'
import { AddInitialValueSheet } from './add-initial-value-sheet'
import { EditInitialValueSheet } from './edit-initial-value-sheet'
import { deleteInitialTransaction } from '../actions'
import { leaveOrganization } from '../members/actions'
import { AddRegularIncomeSheet } from './add-regular-income-sheet'
import { AddRegularExpenseSheet } from './add-regular-expense-sheet'
import { ManageCategoriesDialog } from './manage-categories-dialog'
import { stripWalletMarker } from '@/lib/wallet'
import { formatCurrency } from '@/lib/utils'

type OrganizationRole = 'owner' | 'admin' | 'member'

type OrganizationWithRole = {
	id: string
	name: string
	description: string | null
	owner_id: string
	created_at: string
	user_role: OrganizationRole
	member_count: number
	is_wallet?: boolean
	currency?: string
}

type MemberWithUser = {
	user_id: string
	role: OrganizationRole
	joined_at: string
	user: {
		id: string
		name: string
		email: string
	}
}

type InitialTransaction = {
	id: string
	type: string
	amount: number
	category: string | null
	description: string | null
	occurred_at: string
	assigned_to_user_id: string | null
	assigned_to_name: string | null
	assigned_to_email: string | null
}

type OrganizationSettingsProps = {
	organization: OrganizationWithRole
	members: MemberWithUser[]
	ownerName: string
	initialTransactions?: InitialTransaction[]
	currentUserEmail?: string | null
	currentUserName?: string | null
	currentUserId?: string | null
}

export function OrganizationSettings({
	organization,
	members,
	ownerName,
	initialTransactions = [],
	currentUserEmail,
	currentUserName,
	currentUserId,
}: OrganizationSettingsProps) {
	const router = useRouter()
	const isOwner = organization.user_role === 'owner'
	const canEdit = organization.user_role === 'owner' || organization.user_role === 'admin'
	const isWallet = Boolean(organization.is_wallet)

	// Edit organization state
	const [editDialogOpen, setEditDialogOpen] = useState(false)
	const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false)

	// Delete organization state
	const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
	const [deleteConfirmName, setDeleteConfirmName] = useState('')
	const [deleteConfirmPhrase, setDeleteConfirmPhrase] = useState('')
	const [isDeleting, setIsDeleting] = useState(false)

	// Leave organization state
	const [leaveDialogOpen, setLeaveDialogOpen] = useState(false)
	const [isLeaving, startLeaving] = useTransition()

	// Transfer ownership state
	const [transferDialogOpen, setTransferDialogOpen] = useState(false)
	const [selectedNewOwner, setSelectedNewOwner] = useState<string>('')
	const [transferConfirmation, setTransferConfirmation] = useState('')
	const [isTransferring, setIsTransferring] = useState(false)

	// Delete initial transaction state
	const [deleteInitialDialogOpen, setDeleteInitialDialogOpen] = useState(false)
	const [selectedInitialTx, setSelectedInitialTx] = useState<string | null>(null)
	const [isDeletingInitial, startDeletingInitial] = useTransition()
	const [actionError, setActionError] = useState<string | null>(null)

	const formatDate = (dateString: string) => {
		return new Date(dateString).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
		})
	}

	const getTransactionTypeInfo = (type: string) => {
		switch (type) {
			case 'income':
				return { label: 'Income', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100' }
			case 'expense_business':
				return { label: 'Expense (Biz)', className: 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100' }
			case 'expense_personal':
				return { label: 'Expense (Personal)', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-100' }
			case 'held_allocate':
				return { label: 'Allocation +', className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100' }
			case 'held_return':
				return { label: 'Allocation −', className: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-100' }
			default:
				return { label: type, className: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-100' }
		}
	}

	const handleDeleteInitialTransaction = async () => {
		if (!selectedInitialTx) return

		setActionError(null)
		startDeletingInitial(async () => {
			const result = await deleteInitialTransaction({
				organizationId: organization.id,
				transactionId: selectedInitialTx,
			})

			if (result && 'error' in result) {
				setActionError(result.error || 'Failed to delete initial transaction')
			} else {
				setDeleteInitialDialogOpen(false)
				setSelectedInitialTx(null)
				router.refresh()
			}
		})
	}

	// Get members who can become owners (everyone except current owner)
	const transferableMembers = members.filter((m) => m.user_id !== organization.owner_id)

	// Prepare members list for the AddInitialValueSheet & member transaction sheets
	const membersForSheet = members
		.map((m) => ({
			user_id: m.user_id,
			email: m.user.email || m.user.name || 'Unknown',
			full_name: m.user.name,
		}))
		.filter((m) => Boolean(m.user_id))

	const expectedDeletePhrase = isWallet
		? 'delete this wallet'
		: 'delete this organization'

	const handleDeleteOrganization = async () => {
		if (
			deleteConfirmName !== organization.name ||
			deleteConfirmPhrase.trim().toLowerCase() !== expectedDeletePhrase
		) {
			return
		}

		setActionError(null)
		setIsDeleting(true)
		try {
			const response = await fetch(`/api/organization/${organization.id}`, {
				method: 'DELETE',
			})

			if (response.ok) {
				router.push('/organizations')
				router.refresh()
			} else {
				const data = await response.json()
				setActionError(data.error || 'Failed to delete organization')
			}
		} catch (error) {
			console.error('Error deleting organization:', error)
			setActionError('An error occurred while deleting the organization')
		} finally {
			setIsDeleting(false)
		}
	}

	const handleLeaveOrganization = () => {
		setActionError(null)
		startLeaving(async () => {
			const result = await leaveOrganization(organization.id)
			if (result && 'error' in result) {
				setActionError(result.error || 'Failed to leave organization')
			} else {
				setLeaveDialogOpen(false)
				router.push('/organizations')
				router.refresh()
			}
		})
	}

	const handleTransferOwnership = async () => {
		if (!selectedNewOwner || transferConfirmation !== organization.name) return

		setActionError(null)
		setIsTransferring(true)
		try {
			const response = await fetch(`/api/organization/${organization.id}/transfer-ownership`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ new_owner_id: selectedNewOwner }),
			})

			if (response.ok) {
				setTransferDialogOpen(false)
				router.refresh()
			} else {
				const data = await response.json()
				setActionError(data.error || 'Failed to transfer ownership')
			}
		} catch (error) {
			console.error('Error transferring ownership:', error)
			setActionError('An error occurred while transferring ownership')
		} finally {
			setIsTransferring(false)
		}
	}

	const selectedMember = transferableMembers.find((m) => m.user_id === selectedNewOwner)

	const nameMatches = deleteConfirmName === organization.name
	const phraseMatches = deleteConfirmPhrase.trim().toLowerCase() === expectedDeletePhrase
	const deleteButtonDisabled = !nameMatches || !phraseMatches || isDeleting

	return (
		<div className="container mx-auto py-6 px-4 max-w-4xl">
			{/* Back Button */}
			<Button asChild variant="ghost" className="mb-6">
				<Link href={`/organizations/${organization.id}`}>
					<ArrowLeft className="h-4 w-4 mr-2" />
					Back to Dashboard
				</Link>
			</Button>

			{actionError && (
				<div
					role="alert"
					className="mb-6 flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
				>
					<div className="flex items-center gap-2">
						<AlertCircle className="h-4 w-4 shrink-0" />
						<span>{actionError}</span>
					</div>
					<button
						type="button"
						onClick={() => setActionError(null)}
						className="text-xs font-semibold hover:underline shrink-0"
					>
						Dismiss
					</button>
				</div>
			)}

			{/* Page Header */}
			<div className="mb-8">
				<h1 className="text-3xl font-bold text-foreground">
					{isWallet ? 'Personal Wallet Settings' : 'Organization Settings'}
				</h1>
				<p className="text-muted-foreground mt-2">
					{isWallet
						? `Manage settings and preferences for your personal wallet (${organization.name})`
						: `Manage settings and preferences for ${organization.name}`}
				</p>
			</div>

			<div className="space-y-6">
				{/* Organization Info Card */}
				<Card>
					<CardHeader>
						<div className="flex items-center justify-between">
							<div className="flex items-center gap-3">
								<div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
									{isWallet ? (
										<Wallet className="h-5 w-5 text-primary" />
									) : (
										<Building2 className="h-5 w-5 text-primary" />
									)}
								</div>
								<div>
									<CardTitle>
										{isWallet ? 'Wallet Information' : 'Organization Information'}
									</CardTitle>
									<CardDescription>
										{isWallet
											? 'Basic details about your personal wallet'
											: 'Basic details about your organization'}
									</CardDescription>
								</div>
							</div>
							{canEdit && (
								<Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
									<Pencil className="h-4 w-4 mr-2" />
									Edit
								</Button>
							)}
						</div>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
							{/* Name */}
							<div className="space-y-1">
								<Label className="text-muted-foreground text-sm">
									{isWallet ? 'Wallet Name' : 'Name'}
								</Label>
								<p className="font-medium text-foreground">{organization.name}</p>
							</div>

							{/* Description */}
							<div className="space-y-1 md:col-span-2">
								<Label className="text-muted-foreground text-sm">Description</Label>
								<p className="font-medium text-foreground">
									{stripWalletMarker(organization.description) || (
										<span className="text-muted-foreground italic">No description</span>
									)}
								</p>
							</div>
						</div>

						<div className="border-t pt-4 mt-4">
							<div
								className={`grid grid-cols-1 gap-4 ${
									isWallet ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
								}`}
							>
								{/* Created Date */}
								<div className="flex items-center gap-3">
									<div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
										<Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
									</div>
									<div>
										<p className="text-xs text-muted-foreground">Created</p>
										<p className="text-sm font-medium">{formatDate(organization.created_at)}</p>
									</div>
								</div>

								{/* Currency */}
								<div className="flex items-center gap-3">
									<div className="w-8 h-8 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center">
										<Receipt className="h-4 w-4 text-amber-600 dark:text-amber-400" />
									</div>
									<div>
										<p className="text-xs text-muted-foreground">Currency</p>
										<p className="text-sm font-medium">{organization.currency || 'USD'}</p>
									</div>
								</div>

								{/* Member Count - hide for Wallet */}
								{!isWallet && (
									<div className="flex items-center gap-3">
										<div className="w-8 h-8 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
											<Users className="h-4 w-4 text-green-600 dark:text-green-400" />
										</div>
										<div>
											<p className="text-xs text-muted-foreground">Members</p>
											<p className="text-sm font-medium">{organization.member_count} members</p>
										</div>
									</div>
								)}

								{/* Owner */}
								<div className="flex items-center gap-3">
									<div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
										<Shield className="h-4 w-4 text-purple-600 dark:text-purple-400" />
									</div>
									<div>
										<p className="text-xs text-muted-foreground">
											{isWallet ? 'Wallet Owner' : 'Owner'}
										</p>
										<p className="text-sm font-medium">{ownerName}</p>
									</div>
								</div>
							</div>
						</div>
					</CardContent>
				</Card>

				{/* Personal Wallet Sub Accounts Card */}
				{isWallet && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg flex items-center justify-center">
										<Receipt className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
									</div>
									<div>
										<CardTitle>Wallet Sub-Accounts</CardTitle>
										<CardDescription>
											Manage custom accounts and starting balances for your personal wallet
										</CardDescription>
									</div>
								</div>
								<Button asChild>
									<Link href={`/organizations/${organization.id}/accounts`}>
										Manage Accounts
									</Link>
								</Button>
							</div>
						</CardHeader>
						<CardContent>
							<p className="text-sm text-muted-foreground mb-4">
								Create and organize multiple sub-accounts (like Cash, Bank Accounts, E-Wallets, or Savings) to track your funds across different places.
							</p>
							<div className="flex items-center gap-2">
								<Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
									Dynamic Balance Tracking
								</Badge>
								<Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
									Archive Protected
								</Badge>
							</div>
						</CardContent>
					</Card>
				)}

				{/* Transaction Categories Card */}
				{canEdit && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center">
										<Tag className="h-5 w-5 text-amber-600 dark:text-amber-400" />
									</div>
									<div>
										<CardTitle>Transaction Categories</CardTitle>
										<CardDescription>
											Manage, rename, and unify categories separated by income and expense
										</CardDescription>
									</div>
								</div>
								<Button variant="outline" onClick={() => setManageCategoriesOpen(true)}>
									<Tag className="h-4 w-4 mr-2" />
									Manage Categories
								</Button>
							</div>
						</CardHeader>
						<CardContent className="space-y-4">
							<p className="text-sm text-muted-foreground">
								Categories are separated into Income and Expense so you only see relevant options when recording transactions. You can also unify duplicate or misspelled categories across existing records.
							</p>

							{isWallet && (
								<div className="space-y-2">
									<div>
										<span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block mb-1.5">
											Income Categories
										</span>
										<div className="flex flex-wrap gap-1.5">
											{['Salary', 'Freelance', 'Investments', 'Gifts', 'Other Income'].map((cat) => (
												<Badge
													key={cat}
													variant="secondary"
													className="text-xs font-normal bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
												>
													{cat}
												</Badge>
											))}
										</div>
									</div>

									<div className="pt-2 border-t border-border/50">
										<span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider block mb-1.5">
											Expense Categories
										</span>
										<div className="flex flex-wrap gap-1.5">
											{['Food & Dining', 'Housing', 'Transportation', 'Utilities', 'Other Expense'].map((cat) => (
												<Badge
													key={cat}
													variant="secondary"
													className="text-xs font-normal bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
												>
													{cat}
												</Badge>
											))}
										</div>
									</div>
								</div>
							)}

							<ManageCategoriesDialog
								open={manageCategoriesOpen}
								onOpenChange={setManageCategoriesOpen}
								organizationId={organization.id}
							/>
						</CardContent>
					</Card>
				)}

				{/* Manage Members Card - Admin and Owner */}
				{canEdit && !isWallet && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
										<Users className="h-5 w-5 text-purple-600 dark:text-purple-400" />
									</div>
									<div>
										<CardTitle>Member Management</CardTitle>
										<CardDescription>
											View and manage organization members and invite codes
										</CardDescription>
									</div>
								</div>
								<Button asChild>
									<Link href={`/organizations/${organization.id}/members`}>
										<UserCog className="h-4 w-4 mr-2" />
										Manage Members
									</Link>
								</Button>
							</div>
						</CardHeader>
						<CardContent>
							<div className="space-y-3">
								<div className="flex items-center justify-between">
									<span className="text-sm text-muted-foreground">Total Active Members</span>
									<span className="font-semibold">{organization.member_count}</span>
								</div>
								<p className="text-sm text-muted-foreground">
									Manage member roles, deactivate members (preserves data), generate invite codes for new members, and view membership history.
								</p>
							</div>
						</CardContent>
					</Card>
				)}

				{/* Business Held Allocations - Owner Only */}
				{isOwner && !isWallet && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg flex items-center justify-center">
										<Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
									</div>
									<div>
										<CardTitle>Business Held Allocations</CardTitle>
										<CardDescription>
											Allocate cash on hand to members as baseline business held amounts
										</CardDescription>
									</div>
								</div>
								<Button asChild>
									<Link href={`/organizations/${organization.id}/settings/holdings`}>
										Manage Allocations
									</Link>
								</Button>
							</div>
						</CardHeader>
						<CardContent>
							<p className="text-sm text-muted-foreground">
								Set baseline business held for each member from the available cash on hand. 
								Members&apos; business held will then update automatically as they receive income and create expenses.
							</p>
						</CardContent>
					</Card>
				)}

				{/* Add Transactions for Members - Owner Only */}
				{isOwner && !isWallet && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center">
										<Receipt className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
									</div>
									<div>
										<CardTitle>Add Transactions for Members</CardTitle>
										<CardDescription>
											Record regular income and expenses on behalf of members
										</CardDescription>
									</div>
								</div>
								<div className="flex items-center gap-2">
									<AddRegularIncomeSheet
										organizationId={organization.id}
										members={membersForSheet}
										currentUserEmail={currentUserEmail}
										currentUserId={currentUserId}
									/>
									<AddRegularExpenseSheet
										organizationId={organization.id}
										members={membersForSheet}
										currentUserEmail={currentUserEmail}
										currentUserId={currentUserId}
									/>
								</div>
							</div>
						</CardHeader>
						<CardContent>
							<p className="text-sm text-muted-foreground">
								As an owner, you can record transactions on behalf of any member. These are normal transactions and will affect balances as usual.
							</p>
						</CardContent>
					</Card>
				)}

				{/* Initial Values Section - Owner Only */}
				{isOwner && !isWallet && (
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
										<Receipt className="h-5 w-5 text-blue-600 dark:text-blue-400" />
									</div>
									<div>
										<CardTitle>Initial Values</CardTitle>
										<CardDescription>
											Set up opening balances and initial capital contributions ({members.length} members)
										</CardDescription>
									</div>
								</div>
								<AddInitialValueSheet
									organizationId={organization.id}
									members={membersForSheet}
									currentUserEmail={currentUserEmail}
									currentUserName={currentUserName}
									currentUserId={currentUserId}
								/>
							</div>
						</CardHeader>
						<CardContent>
							{initialTransactions.length === 0 ? (
								<div className="text-center py-8 text-muted-foreground">
									<p>No initial transactions set up yet.</p>
									<p className="text-sm mt-1">
										Add initial values to set up your organization&apos;s starting financial state.
									</p>
								</div>
							) : (
								<div className="space-y-2">
									{initialTransactions.map((tx) => {
										const typeInfo = getTransactionTypeInfo(tx.type)
										return (
											<div
												key={tx.id}
												className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent/50 transition-colors"
											>
												<div className="flex-1 space-y-1">
													<div className="flex items-center gap-2">
														<Badge className={typeInfo.className}>{typeInfo.label}</Badge>
														<span className="font-semibold">
															{formatCurrency(tx.amount, organization.currency)}
														</span>
														{tx.category && (
															<span className="text-sm text-muted-foreground">
																• {tx.category}
															</span>
														)}
													</div>
													<div className="flex items-center gap-3 text-sm text-muted-foreground">
														<span>{formatDate(tx.occurred_at)}</span>
														<span>•</span>
														<span>
															Assigned to:{' '}
															{tx.assigned_to_name ||
																tx.assigned_to_email ||
																'Organization'}
														</span>
													</div>
													{tx.description && (
														<p className="text-sm text-muted-foreground">{tx.description}</p>
													)}
												</div>
												<div className="flex items-center gap-1">
													<EditInitialValueSheet
														organizationId={organization.id}
														members={membersForSheet}
														currentUserEmail={currentUserEmail}
														currentUserId={currentUserId}
														initialTransaction={tx}
													/>
													<Button
														variant="ghost"
														size="sm"
														onClick={() => {
															setSelectedInitialTx(tx.id)
															setDeleteInitialDialogOpen(true)
														}}
													>
														<Trash2 className="h-4 w-4 text-destructive" />
													</Button>
												</div>
											</div>
										)
									})}
								</div>
							)}
						</CardContent>
					</Card>
				)}

				{/* Leave Organization - Non-Owner Only */}
				{!isOwner && !isWallet && (
					<Card className="border-destructive/50">
						<CardHeader>
							<div className="flex items-center gap-3">
								<div className="w-10 h-10 bg-destructive/10 rounded-lg flex items-center justify-center">
									<LogOut className="h-5 w-5 text-destructive" />
								</div>
								<div>
									<CardTitle className="text-destructive">Leave Organization</CardTitle>
									<CardDescription>
										Remove your active membership from this organization
									</CardDescription>
								</div>
							</div>
						</CardHeader>
						<CardContent>
							<div className="flex items-center justify-between p-4 border border-destructive/30 rounded-lg bg-destructive/5">
								<div className="flex items-start gap-3">
									<LogOut className="h-5 w-5 text-destructive mt-0.5" />
									<div>
										<h4 className="font-medium text-destructive">Leave {organization.name}</h4>
										<p className="text-sm text-muted-foreground">
											You will lose access to this organization unless an admin or owner reactivates your membership or invites you again. Your historical transactions and contributions will be preserved.
										</p>
									</div>
								</div>
								<Dialog
									open={leaveDialogOpen}
									onOpenChange={(open) => {
										setLeaveDialogOpen(open)
										setActionError(null)
									}}
								>
									<DialogTrigger asChild>
										<Button variant="destructive">Leave Organization</Button>
									</DialogTrigger>
									<DialogContent>
										<DialogHeader>
											<DialogTitle className="text-destructive">Leave Organization</DialogTitle>
											<DialogDescription>
												Are you sure you want to leave <strong>{organization.name}</strong>? You will no longer have access to its dashboard or records unless re-invited.
											</DialogDescription>
										</DialogHeader>
										{actionError && (
											<div
												role="alert"
												className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
											>
												<AlertCircle className="h-4 w-4 shrink-0" />
												<span>{actionError}</span>
											</div>
										)}
										<DialogFooter>
											<Button
												variant="outline"
												onClick={() => setLeaveDialogOpen(false)}
												disabled={isLeaving}
											>
												Cancel
											</Button>
											<Button
												variant="destructive"
												onClick={handleLeaveOrganization}
												disabled={isLeaving}
											>
												{isLeaving ? 'Leaving...' : 'Confirm Leave'}
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>
							</div>
						</CardContent>
					</Card>
				)}

				{/* Danger Zone - Owner Only */}
				{isOwner && (
					<Card className="border-destructive/50">
						<CardHeader>
							<div className="flex items-center gap-3">
								<div className="w-10 h-10 bg-destructive/10 rounded-lg flex items-center justify-center">
									<AlertTriangle className="h-5 w-5 text-destructive" />
								</div>
								<div>
									<CardTitle className="text-destructive">Danger Zone</CardTitle>
									<CardDescription>
										Irreversible actions that require careful consideration
									</CardDescription>
								</div>
							</div>
						</CardHeader>
						<CardContent className="space-y-4">
							{/* Transfer Ownership - hide for Wallet */}
							{!isWallet && (
								<div className="flex items-center justify-between p-4 border rounded-lg">
									<div className="flex items-start gap-3">
										<UserCog className="h-5 w-5 text-muted-foreground mt-0.5" />
										<div>
											<h4 className="font-medium text-foreground">Transfer Ownership</h4>
											<p className="text-sm text-muted-foreground">
												Transfer this organization to another member. You will become an Admin.
											</p>
										</div>
									</div>
									<Dialog
										open={transferDialogOpen}
										onOpenChange={(open) => {
											setTransferDialogOpen(open)
											setActionError(null)
										}}
									>
										<DialogTrigger asChild>
											<Button variant="outline">Transfer</Button>
										</DialogTrigger>
										<DialogContent>
											<DialogHeader>
												<DialogTitle>Transfer Ownership</DialogTitle>
												<DialogDescription>
													Select a member to become the new owner of this organization. This action
													cannot be undone. You will be demoted to Admin.
												</DialogDescription>
											</DialogHeader>
											<div className="space-y-4 py-4">
												{actionError && (
													<div
														role="alert"
														className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
													>
														<AlertCircle className="h-4 w-4 shrink-0" />
														<span>{actionError}</span>
													</div>
												)}
												{transferableMembers.length === 0 ? (
													<div className="rounded-lg border border-border/70 bg-muted/40 p-4 text-sm text-muted-foreground">
														No other active members are available. Invite a member first to transfer ownership.
													</div>
												) : (
													<>
														<div className="space-y-2">
															<Label>Select New Owner</Label>
															<Select value={selectedNewOwner} onValueChange={setSelectedNewOwner}>
																<SelectTrigger className="w-full">
																	<SelectValue placeholder="Choose a member..." />
																</SelectTrigger>
																<SelectContent>
																	{transferableMembers.map((member) => (
																		<SelectItem key={member.user_id} value={member.user_id}>
																			{member.user.name} ({member.user.email}) - {member.role}
																		</SelectItem>
																	))}
																</SelectContent>
															</Select>
															{selectedMember && (
																<p className="text-sm text-muted-foreground">
																	<strong>{selectedMember.user.name}</strong> will become the new owner.
																</p>
															)}
														</div>
														<div className="space-y-2">
															<Label>
																Type <strong className="text-foreground">{organization.name}</strong> to
																confirm
															</Label>
															<Input
																value={transferConfirmation}
																onChange={(e) => setTransferConfirmation(e.target.value)}
																placeholder="Enter organization name"
															/>
															{transferConfirmation.length > 0 &&
																transferConfirmation !== organization.name && (
																	<p className="text-xs text-destructive">
																		Must match &ldquo;{organization.name}&rdquo; exactly.
																	</p>
																)}
														</div>
													</>
												)}
											</div>
											<DialogFooter>
												<Button
													variant="outline"
													onClick={() => {
														setTransferDialogOpen(false)
														setSelectedNewOwner('')
														setTransferConfirmation('')
													}}
												>
													Cancel
												</Button>
												<Button
													variant="destructive"
													onClick={handleTransferOwnership}
													disabled={
														!selectedNewOwner ||
														transferConfirmation !== organization.name ||
														isTransferring
													}
												>
													{isTransferring ? 'Transferring...' : 'Transfer Ownership'}
												</Button>
											</DialogFooter>
										</DialogContent>
									</Dialog>
								</div>
							)}

							{/* Delete Organization / Personal Wallet */}
							<div className="flex items-center justify-between p-4 border border-destructive/30 rounded-lg bg-destructive/5">
								<div className="flex items-start gap-3">
									<Trash2 className="h-5 w-5 text-destructive mt-0.5" />
									<div>
										<h4 className="font-medium text-destructive">
											{isWallet ? 'Delete Personal Wallet' : 'Delete Organization'}
										</h4>
										<p className="text-sm text-muted-foreground">
											{isWallet
												? 'Permanently delete this personal wallet and all its transactions, sub-accounts, and history.'
												: 'Permanently delete this organization and all its data including transactions, members, invites, and balances.'}
										</p>
									</div>
								</div>
								<Dialog
									open={deleteDialogOpen}
									onOpenChange={(open) => {
										setDeleteDialogOpen(open)
										setActionError(null)
									}}
								>
									<DialogTrigger asChild>
										<Button variant="destructive">Delete</Button>
									</DialogTrigger>
									<DialogContent>
										<DialogHeader>
											<DialogTitle className="text-destructive">
												{isWallet ? 'Delete Personal Wallet' : 'Delete Organization'}
											</DialogTitle>
											<DialogDescription>
												This action <strong>cannot be undone</strong>. This will permanently delete{' '}
												<strong>{organization.name}</strong> and remove all associated data
												including:
											</DialogDescription>
										</DialogHeader>
										<div className="py-4">
											{isWallet ? (
												<ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
													<li>All wallet transactions (income, expenses, transfers)</li>
													<li>All sub-accounts and starting balances</li>
													<li>All transaction categories and history</li>
												</ul>
											) : (
												<ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
													<li>All transactions (income, expenses)</li>
													<li>All member associations and roles</li>
													<li>All invite codes</li>
													<li>All member balances and contributions</li>
													<li>All reimbursement requests</li>
												</ul>
											)}
											<div className="mt-4 space-y-4">
												{actionError && (
													<div
														role="alert"
														className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
													>
														<AlertCircle className="h-4 w-4 shrink-0" />
														<span>{actionError}</span>
													</div>
												)}
												<div className="space-y-2">
													<Label>
														Type <strong className="text-foreground">{organization.name}</strong> to
														confirm
													</Label>
													<Input
														value={deleteConfirmName}
														onChange={(e) => setDeleteConfirmName(e.target.value)}
														placeholder={isWallet ? 'Enter wallet name' : 'Enter organization name'}
														className="border-destructive/50 focus-visible:ring-destructive/50"
													/>
													{deleteConfirmName.length > 0 && !nameMatches && (
														<p className="text-xs text-destructive">
															Does not match &ldquo;{organization.name}&rdquo; yet.
														</p>
													)}
												</div>
												<div className="space-y-2">
													<Label>
														Type{' '}
														<strong className="text-foreground">
															{expectedDeletePhrase}
														</strong>{' '}
														to confirm
													</Label>
													<Input
														value={deleteConfirmPhrase}
														onChange={(e) => setDeleteConfirmPhrase(e.target.value)}
														placeholder={expectedDeletePhrase}
														className="border-destructive/50 focus-visible:ring-destructive/50"
													/>
													{deleteConfirmPhrase.length > 0 && !phraseMatches && (
														<p className="text-xs text-destructive">
															Must match &ldquo;{expectedDeletePhrase}&rdquo;.
														</p>
													)}
												</div>
											</div>
										</div>
										<DialogFooter>
											<Button
												variant="outline"
												onClick={() => {
													setDeleteDialogOpen(false)
													setDeleteConfirmName('')
													setDeleteConfirmPhrase('')
												}}
											>
												Cancel
											</Button>
											<Button
												variant="destructive"
												onClick={handleDeleteOrganization}
												disabled={deleteButtonDisabled}
											>
												{isDeleting
													? 'Deleting...'
													: isWallet
													? 'Delete Wallet'
													: 'Delete Organization'}
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>
							</div>
						</CardContent>
					</Card>
				)}
			</div>

			{/* Edit Organization Dialog */}
			<EditOrganizationDialog
				open={editDialogOpen}
				onOpenChange={setEditDialogOpen}
				organization={organization}
			/>

			{/* Delete Initial Transaction Dialog */}
			<Dialog
				open={deleteInitialDialogOpen}
				onOpenChange={(open) => {
					setDeleteInitialDialogOpen(open)
					setActionError(null)
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Delete Initial Transaction</DialogTitle>
						<DialogDescription>
							Are you sure you want to delete this initial transaction? This action cannot be undone.
						</DialogDescription>
					</DialogHeader>
					{actionError && (
						<div
							role="alert"
							className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
						>
							<AlertCircle className="h-4 w-4 shrink-0" />
							<span>{actionError}</span>
						</div>
					)}
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setDeleteInitialDialogOpen(false)
								setSelectedInitialTx(null)
							}}
						>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={handleDeleteInitialTransaction}
							disabled={isDeletingInitial}
						>
							{isDeletingInitial ? 'Deleting...' : 'Delete'}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
