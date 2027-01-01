import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { GroupService } from '../../../core/services/group.service';
import { ExpenseService } from '../../../core/services/expense.service';
import { SettlementService } from '../../../core/services/settlement.service';
import { AuthService } from '../../../core/services/auth.service';
import { DateInputComponent } from '../../../shared/components/date-input/date-input.component';
import { Group, GroupMember, ActivityLogItem } from '../../../core/models/group.model';
import { Expense, ExpenseCategory, ExpenseSplitInput } from '../../../core/models/expense.model';
import { GroupBalanceSummary, SuggestedTransfer } from '../../../core/models/settlement.model';

export interface MemberSpendCard {
  userId: number;
  fullName: string;
  username: string;
  initials: string;
  slotNumber: number;
  isCurrentUser: boolean;
  isCreator: boolean;
  totalPaid: number;
  fairShare: number;
  netBalance: number;
}

export interface CategorySpendCard {
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  totalAmount: number;
  billCount: number;
  percentage: number;
}

export interface SubgroupMemberMetric {
  userId: number;
  fullName: string;
  totalPaid: number;
  fairShare: number;
  netBalance: number;
}

export interface SubgroupBreakdown {
  letter: string;
  title: string;
  billCount: number;
  subtotal: number;
  members: SubgroupMemberMetric[];
}

@Component({
  selector: 'app-group-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DateInputComponent],
  templateUrl: './group-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./group-detail.component.css']
})
export class GroupDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private groupService = inject(GroupService);
  private expenseService = inject(ExpenseService);
  private settlementService = inject(SettlementService);
  authService = inject(AuthService);

  groupId!: number;
  group: Group | null = null;
  balances: GroupBalanceSummary | null = null;
  expenses: Expense[] = [];
  activities: ActivityLogItem[] = [];
  categories: ExpenseCategory[] = [];

  activeTab: 'WORKSPACE' | 'MEMBERS' | 'ACTIVITY' = 'WORKSPACE';
  isLoading = true;
  loadError = '';
  toastMessage = '';

  // Cached Derived View State (Prevents infinite CD / DOM churn)
  isTripMode = false;
  modeLabel = 'Room Sharing';
  modeIcon = 'home';
  targetMembersCount = 0;
  waitingSlotNumbers: number[] = [];
  availableYears: number[] = [
    new Date().getFullYear() - 2,
    new Date().getFullYear() - 1,
    new Date().getFullYear(),
    new Date().getFullYear() + 1
  ];
  showingPeriodLabel = 'All Months';
  periodExpenses: Expense[] = [];
  filteredExpenses: Expense[] = [];
  paginatedExpenses: Expense[] = [];
  totalPeriodSpend = 0;
  totalFilteredSpend = 0;
  totalPages = 1;
  pageNumbers: number[] = [1];
  hasActiveTableFilters = false;
  memberSpendCards: MemberSpendCard[] = [];
  mySuggestedTransfers: SuggestedTransfer[] = [];
  categoryBreakdownCards: CategorySpendCard[] = [];
  memberSubgroups: SubgroupBreakdown[] = [];
  categoryDetailBills: Expense[] = [];

  // Period Filter (Month & Year)
  selectedMonth: number = 0; // 0 = All Months (Full Year) or 1..12
  selectedYear: number = new Date().getFullYear();
  private initialPeriodAutoSelected = false;

  readonly monthsList = [
    { value: 0, label: 'All Months (Full Year)' },
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  // Shared Bills Table Filters & Pagination
  filterPaidByUserId: number = 0; // 0 = All
  filterSplitWith: string = 'ALL'; // 'ALL' | 'ALL_MEMBERS' | 'USER_<id>'
  filterCategoryId: number = 0; // 0 = All
  filterSearchText: string = '';
  currentPage = 1;
  readonly pageSize = 10;

  // Modals
  showBillModal = false;
  isEditingBill = false;
  editingExpenseId: number | null = null;

  showCategoryModal = false;
  showSplitBreakdownModal = false;
  selectedMemberForBreakdown: MemberSpendCard | null = null;

  showCategoryDetailsModal = false;
  selectedCategoryForDetails: CategorySpendCard | null = null;

  showSettleModal = false;
  showAddMemberModal = false;

  // Add / Edit Shared Bill Form
  billDate: string = this.getTodayDateStr();
  billAmount: number | null = null;
  billTitle: string = '';
  billCategoryId: number | null = null;
  billPayerId: number | null = null;
  billSplitMethod: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES' = 'EQUAL';
  billSelectedMemberIds: number[] = [];
  billCustomValues: { [userId: number]: number } = {};
  billSplitAcrossMonths = false;
  billInstallmentMonths = 3;
  billNotes = '';

  // Add Custom Category Form
  newCategoryName = '';
  newCategoryColor = '#6366f1';
  readonly categoryColorOptions = [
    '#6366f1', '#0284c7', '#10b981', '#f97316',
    '#ec4899', '#eab308', '#8b5cf6', '#ef4444'
  ];

  // Settle Form
  settlePayerId!: number;
  settlePayeeId!: number;
  settleAmount!: number;
  settlePayerName = '';
  settlePayeeName = '';
  settleMethod = 'UPI (Google Pay, PhonePe, Paytm)';
  settleProof = '';
  settleProofImage = '';
  settleProofFilename = '';
  isUploadingScreenshot = false;
  showProofViewer = false;
  proofViewerUrl = '';

  // Add Member
  addUserId: number | null = null;

  isSaving = false;
  errorMessage = '';
  copySuccess = false;

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.groupId = Number(id);
        this.initialPeriodAutoSelected = false;
        this.loadCategories();
        this.loadAll();
      }
    });
  }

  loadCategories(selectCatId?: number) {
    if (!this.groupId) return;
    this.expenseService.getCategories(this.groupId).subscribe(cats => {
      this.categories = cats;
      if (selectCatId) {
        this.billCategoryId = selectCatId;
      } else if (!this.billCategoryId && cats.length > 0) {
        this.billCategoryId = cats[0].id;
      }
    });
  }

  loadAll() {
    this.isLoading = true;
    this.loadError = '';
    this.groupService.getGroup(this.groupId).subscribe({
      next: g => {
        this.group = g;
        this.billPayerId = this.authService.currentUser()?.id || g.members[0]?.user_id;
        this.recomputeViewState();
        this.loadBalances();
        this.loadExpenses();
        this.loadActivity();
      },
      error: err => {
        this.isLoading = false;
        this.loadError = err?.error?.detail || 'Could not load this sharing workspace.';
      }
    });
  }

  loadBalances() {
    this.groupService.getGroupBalances(this.groupId).subscribe({
      next: b => {
        this.balances = b;
        this.isLoading = false;
        this.recomputeViewState();
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  loadExpenses() {
    this.expenseService.getExpenses({ groupId: this.groupId, limit: 1000 }).subscribe({
      next: exp => {
        this.expenses = exp || [];
        if (!this.initialPeriodAutoSelected) {
          this.initialPeriodAutoSelected = true;
          const now = new Date();
          const curM = now.getMonth() + 1;
          const curY = now.getFullYear();
          const hasCurrentMonth = this.expenses.some(e => {
            const d = new Date(e.date);
            return d.getFullYear() === curY && (d.getMonth() + 1) === curM;
          });
          this.selectedYear = curY;
          // Default to current month if bills exist this month (or group empty), else All Months so past bills are immediately visible
          this.selectedMonth = (hasCurrentMonth || this.expenses.length === 0) ? curM : 0;
        }
        this.currentPage = 1;
        this.recomputeViewState();
      },
      error: () => {
        this.expenses = [];
        this.recomputeViewState();
      }
    });
  }

  loadActivity() {
    this.groupService.getGroupActivity(this.groupId).subscribe({
      next: act => {
        this.activities = act || [];
      },
      error: () => {
        this.activities = [];
      }
    });
  }

  onPeriodChange() {
    this.currentPage = 1;
    this.recomputeViewState();
  }

  onTableFilterChange() {
    this.currentPage = 1;
    this.recomputeViewState();
  }

  setPage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.recomputePagination();
  }

  resetTableFilters() {
    this.filterPaidByUserId = 0;
    this.filterSplitWith = 'ALL';
    this.filterCategoryId = 0;
    this.filterSearchText = '';
    this.currentPage = 1;
    this.recomputeViewState();
  }

  recomputeViewState() {
    const g = this.group;
    this.isTripMode = (g?.group_type || 'ROOM').toUpperCase() === 'TRIP';
    this.modeLabel = this.isTripMode ? 'Trip Sharing' : 'Room Sharing';
    this.modeIcon = this.isTripMode ? 'flight_takeoff' : 'home';

    const joined = g?.members?.length || 0;
    this.targetMembersCount = Math.max(joined, g?.target_members || joined);

    const slots: number[] = [];
    for (let i = joined + 1; i <= this.targetMembersCount; i++) {
      slots.push(i);
    }
    this.waitingSlotNumbers = slots;

    const curY = new Date().getFullYear();
    const years = new Set<number>([curY - 2, curY - 1, curY, curY + 1]);
    for (const e of this.expenses) {
      const yr = new Date(e.date).getFullYear();
      if (!isNaN(yr)) years.add(yr);
    }
    this.availableYears = Array.from(years).sort((a, b) => a - b);

    if (Number(this.selectedMonth) === 0) {
      this.showingPeriodLabel = `All Months ${this.selectedYear}`;
    } else {
      const mName = this.monthsList.find(m => m.value === Number(this.selectedMonth))?.label || '';
      this.showingPeriodLabel = `${mName} ${this.selectedYear}`;
    }

    // Period-filtered Expenses
    this.periodExpenses = this.expenses.filter(e => {
      const d = new Date(e.date);
      if (d.getFullYear() !== Number(this.selectedYear)) return false;
      if (Number(this.selectedMonth) !== 0 && (d.getMonth() + 1) !== Number(this.selectedMonth)) {
        return false;
      }
      return true;
    });

    this.totalPeriodSpend = this.periodExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

    // Table-filtered Expenses
    this.hasActiveTableFilters = (
      Number(this.filterPaidByUserId) !== 0 ||
      this.filterSplitWith !== 'ALL' ||
      Number(this.filterCategoryId) !== 0 ||
      this.filterSearchText.trim().length > 0
    );

    this.filteredExpenses = this.periodExpenses.filter(e => {
      if (Number(this.filterPaidByUserId) !== 0 && e.payer_id !== Number(this.filterPaidByUserId)) {
        return false;
      }
      if (Number(this.filterCategoryId) !== 0 && e.category_id !== Number(this.filterCategoryId)) {
        return false;
      }
      if (this.filterSplitWith === 'ALL_MEMBERS') {
        const memberCount = g?.members?.length || 0;
        const participantIds = new Set((e.splits || []).map(s => s.user_id));
        if (participantIds.size < memberCount) return false;
      } else if (this.filterSplitWith.startsWith('USER_')) {
        const uid = Number(this.filterSplitWith.replace('USER_', ''));
        if (!(e.splits || []).some(s => s.user_id === uid)) return false;
      }
      if (this.filterSearchText.trim()) {
        const q = this.filterSearchText.trim().toLowerCase();
        const hitTitle = (e.title || '').toLowerCase().includes(q);
        const hitNotes = (e.notes || '').toLowerCase().includes(q);
        const hitMerch = (e.merchant || '').toLowerCase().includes(q);
        if (!hitTitle && !hitNotes && !hitMerch) return false;
      }
      return true;
    });

    this.totalFilteredSpend = this.filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    this.recomputePagination();

    // Member Spend Cards
    if (!g) {
      this.memberSpendCards = [];
    } else {
      const curUserId = this.authService.currentUser()?.id;
      const paidMap = new Map<number, number>();
      const shareMap = new Map<number, number>();

      for (const exp of this.periodExpenses) {
        paidMap.set(exp.payer_id, (paidMap.get(exp.payer_id) || 0) + Number(exp.amount || 0));
        for (const s of exp.splits || []) {
          shareMap.set(s.user_id, (shareMap.get(s.user_id) || 0) + Number(s.allocated_amount || 0));
        }
      }

      this.memberSpendCards = (g.members || []).map((m, idx) => {
        const paid = Math.round((paidMap.get(m.user_id) || 0) * 100) / 100;
        const share = Math.round((shareMap.get(m.user_id) || 0) * 100) / 100;
        const net = Math.round((paid - share) * 100) / 100;
        return {
          userId: m.user_id,
          fullName: m.user?.full_name || `User ${m.user_id}`,
          username: m.user?.username || `user${m.user_id}`,
          initials: this.getInitials(m.user?.full_name || 'U'),
          slotNumber: idx + 1,
          isCurrentUser: m.user_id === curUserId,
          isCreator: m.user_id === g.created_by_id || m.role === 'admin',
          totalPaid: paid,
          fairShare: share,
          netBalance: net
        };
      });
    }

    const activeUserId = this.authService.currentUser()?.id;
    this.mySuggestedTransfers = (this.balances?.suggested_transfers || []).filter(
      t => !!activeUserId && (t.payer_id === activeUserId || t.payee_id === activeUserId)
    );

    // Category Breakdown Cards
    const catMap = new Map<number, CategorySpendCard>();
    for (const exp of this.periodExpenses) {
      const catId = exp.category_id;
      const existing = catMap.get(catId);
      const amt = Number(exp.amount || 0);
      if (existing) {
        existing.totalAmount += amt;
        existing.billCount += 1;
      } else {
        catMap.set(catId, {
          categoryId: catId,
          name: exp.category?.name || 'General',
          icon: exp.category?.icon || 'receipt',
          color: exp.category?.color || '#6366f1',
          totalAmount: amt,
          billCount: 1,
          percentage: 0
        });
      }
    }

    this.categoryBreakdownCards = Array.from(catMap.values())
      .map(item => ({
        ...item,
        totalAmount: Math.round(item.totalAmount * 100) / 100,
        percentage: this.totalPeriodSpend > 0
          ? Math.round((item.totalAmount / this.totalPeriodSpend) * 1000) / 10
          : 0
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    this.recomputeModalLists();
  }

  recomputePagination() {
    this.totalPages = Math.max(1, Math.ceil(this.filteredExpenses.length / this.pageSize));
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedExpenses = this.filteredExpenses.slice(start, start + this.pageSize);
    const pages: number[] = [];
    for (let i = 1; i <= this.totalPages; i++) pages.push(i);
    this.pageNumbers = pages;
  }

  recomputeModalLists() {
    // Detailed Split Breakdown Subgroups
    if (!this.selectedMemberForBreakdown || !this.group) {
      this.memberSubgroups = [];
    } else {
      const groupsMap = new Map<string, Expense[]>();
      for (const exp of this.periodExpenses) {
        const participantIds = Array.from(new Set((exp.splits || []).map(s => s.user_id))).sort((a, b) => a - b);
        const key = participantIds.join(',');
        const list = groupsMap.get(key) || [];
        list.push(exp);
        groupsMap.set(key, list);
      }

      const memberLookup = new Map<number, string>();
      for (const m of this.group.members) {
        memberLookup.set(m.user_id, m.user?.full_name || `User ${m.user_id}`);
      }

      const subgroups: SubgroupBreakdown[] = [];
      let idx = 0;

      for (const [key, exps] of groupsMap.entries()) {
        const uids = key ? key.split(',').map(Number) : [];
        if (!uids.includes(this.selectedMemberForBreakdown.userId)) continue;

        const letter = String.fromCharCode(65 + idx);
        idx++;
        const names = uids.map(uid => memberLookup.get(uid) || `User ${uid}`);
        const title = `${letter}: ${names.join(', ')}`;
        const subtotal = exps.reduce((s, e) => s + Number(e.amount || 0), 0);

        const members: SubgroupMemberMetric[] = uids.map(uid => {
          const totalPaid = exps
            .filter(e => e.payer_id === uid)
            .reduce((s, e) => s + Number(e.amount || 0), 0);
          const fairShare = exps.reduce((s, e) => {
            const sp = (e.splits || []).find(x => x.user_id === uid);
            return s + (sp ? Number(sp.allocated_amount || 0) : 0);
          }, 0);
          return {
            userId: uid,
            fullName: memberLookup.get(uid) || `User ${uid}`,
            totalPaid: Math.round(totalPaid * 100) / 100,
            fairShare: Math.round(fairShare * 100) / 100,
            netBalance: Math.round((totalPaid - fairShare) * 100) / 100
          };
        });

        subgroups.push({
          letter,
          title,
          billCount: exps.length,
          subtotal: Math.round(subtotal * 100) / 100,
          members
        });
      }

      this.memberSubgroups = subgroups;
    }

    // Category Details Itemized Bills
    if (!this.selectedCategoryForDetails) {
      this.categoryDetailBills = [];
    } else {
      this.categoryDetailBills = this.periodExpenses.filter(
        e => e.category_id === this.selectedCategoryForDetails!.categoryId
      );
    }
  }

  // Formatting Helpers
  getInitials(name: string): string {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  getCategoryIconName(icon: string): string {
    const map: Record<string, string> = {
      'utensils': 'restaurant',
      'shopping-cart': 'shopping_cart',
      'home': 'home',
      'car': 'directions_car',
      'shopping-bag': 'shopping_bag',
      'film': 'movie',
      'zap': 'bolt',
      'fuel': 'local_gas_station',
      'plane': 'flight',
      'heart-pulse': 'medical_services',
      'sparkles': 'auto_awesome',
      'book-open': 'menu_book',
      'trending-up': 'trending_up',
      'more-horizontal': 'more_horiz'
    };
    return map[icon] || 'receipt_long';
  }

  getSplitWithLabel(exp: Expense): string {
    const splits = exp.splits || [];
    if (splits.length === 0) return 'All members';
    const totalMembers = this.group?.members?.length || 0;
    if (totalMembers > 1 && splits.length >= totalMembers) {
      return `All ${splits.length} members`;
    }
    if (splits.length === 1) {
      const onlyUser = this.group?.members.find(m => m.user_id === splits[0].user_id);
      return `Only ${onlyUser ? onlyUser.user.full_name.split(' ')[0] : '1 member'}`;
    }
    return splits
      .map(s => s.user?.full_name?.split(' ')[0] || this.getMemberFirstName(s.user_id))
      .join(', ');
  }

  getMemberFirstName(userId: number): string {
    const m = this.group?.members.find(x => x.user_id === userId);
    return m ? m.user.full_name.split(' ')[0] : `User ${userId}`;
  }

  getPerPersonDisplay(exp: Expense): string {
    const splits = exp.splits || [];
    if (splits.length === 0) return '—';
    if (exp.split_method === 'EQUAL') {
      const avg = Number(exp.amount) / splits.length;
      return `₹${avg.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / person`;
    }
    const curUserId = this.authService.currentUser()?.id;
    const mySplit = splits.find(s => s.user_id === curUserId);
    if (mySplit) {
      return `You: ₹${Number(mySplit.allocated_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `${exp.split_method} (${splits.length})`;
  }

  getTodayDateStr(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // Passkey Copy
  copyInviteCode() {
    if (this.group?.invite_code) {
      navigator.clipboard.writeText(this.group.invite_code);
      this.copySuccess = true;
      setTimeout(() => this.copySuccess = false, 2000);
    }
  }

  // Open Enter New Shared Bill Modal
  openNewBillModal(preselectCategoryId?: number) {
    if (!this.group) return;
    this.isEditingBill = false;
    this.editingExpenseId = null;
    this.errorMessage = '';
    this.billDate = this.getTodayDateStr();
    this.billAmount = null;
    this.billTitle = '';
    this.billCategoryId = preselectCategoryId || this.categories[0]?.id || null;
    this.billPayerId = this.authService.currentUser()?.id || this.group.members[0]?.user_id || null;
    this.billSplitMethod = 'EQUAL';
    this.billSelectedMemberIds = this.group.members.map(m => m.user_id);
    this.billCustomValues = {};
    this.billSplitAcrossMonths = false;
    this.billInstallmentMonths = 3;
    this.billNotes = '';
    this.syncCustomValuesForMethod();
    this.showBillModal = true;
  }

  canManageExpense(exp: Expense): boolean {
    const uid = this.authService.currentUser()?.id;
    return !!uid && exp.creator_id === uid;
  }

  // Open Edit Shared Bill Modal
  openEditBillModal(exp: Expense) {
    if (!this.group || !this.canManageExpense(exp)) return;
    this.isEditingBill = true;
    this.editingExpenseId = exp.id;
    this.errorMessage = '';
    this.billDate = exp.date ? exp.date.slice(0, 10) : this.getTodayDateStr();
    this.billAmount = Number(exp.amount);
    this.billTitle = exp.title;
    this.billCategoryId = exp.category_id;
    this.billPayerId = exp.payer_id;
    this.billSplitMethod = exp.split_method || 'EQUAL';
    this.billSelectedMemberIds = (exp.splits && exp.splits.length > 0)
      ? exp.splits.map(s => s.user_id)
      : this.group.members.map(m => m.user_id);
    this.billCustomValues = {};
    for (const s of exp.splits || []) {
      this.billCustomValues[s.user_id] = this.billSplitMethod === 'EXACT'
        ? Number(s.allocated_amount)
        : Number(s.split_value || 0);
    }
    this.billSplitAcrossMonths = false;
    this.billNotes = exp.notes || '';
    this.showBillModal = true;
  }

  // Split Between Member Selection Helpers
  isMemberSelectedForSplit(userId: number): boolean {
    return this.billSelectedMemberIds.includes(userId);
  }

  toggleMemberForSplit(userId: number) {
    if (this.isMemberSelectedForSplit(userId)) {
      if (this.billSelectedMemberIds.length > 1) {
        this.billSelectedMemberIds = this.billSelectedMemberIds.filter(id => id !== userId);
      }
    } else {
      this.billSelectedMemberIds = [...this.billSelectedMemberIds, userId];
    }
    this.syncCustomValuesForMethod();
  }

  selectAllMembersForSplit() {
    if (!this.group) return;
    this.billSelectedMemberIds = this.group.members.map(m => m.user_id);
    this.syncCustomValuesForMethod();
  }

  selectOnlyMeForSplit() {
    const myId = this.authService.currentUser()?.id || this.billPayerId || this.group?.members[0]?.user_id;
    if (myId) {
      this.billSelectedMemberIds = [myId];
      this.syncCustomValuesForMethod();
    }
  }

  setBillSplitMethod(method: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARES') {
    this.billSplitMethod = method;
    this.syncCustomValuesForMethod();
  }

  syncCustomValuesForMethod() {
    const n = this.billSelectedMemberIds.length || 1;
    const total = Number(this.billAmount || 0);
    if (this.billSplitMethod === 'EXACT') {
      const equalAmt = total > 0 ? Math.round((total / n) * 100) / 100 : 0;
      for (const uid of this.billSelectedMemberIds) {
        if (this.billCustomValues[uid] === undefined) {
          this.billCustomValues[uid] = equalAmt;
        }
      }
    } else if (this.billSplitMethod === 'PERCENT') {
      const equalPct = Math.round((100 / n) * 100) / 100;
      for (const uid of this.billSelectedMemberIds) {
        this.billCustomValues[uid] = equalPct;
      }
    } else if (this.billSplitMethod === 'SHARES') {
      for (const uid of this.billSelectedMemberIds) {
        if (!this.billCustomValues[uid] || this.billCustomValues[uid] <= 0) {
          this.billCustomValues[uid] = 1;
        }
      }
    }
  }

  get perPersonPreviewAmount(): number {
    const amt = Number(this.billAmount || 0);
    const n = this.billSelectedMemberIds.length || 1;
    return amt > 0 ? amt / n : 0;
  }

  get customSplitSum(): number {
    return this.billSelectedMemberIds.reduce((sum, uid) => sum + Number(this.billCustomValues[uid] || 0), 0);
  }

  get monthlyInstallmentPreview(): number {
    const amt = Number(this.billAmount || 0);
    const months = Number(this.billInstallmentMonths || 1);
    return amt > 0 && months > 0 ? amt / months : 0;
  }

  getShareForUserInSharesMode(userId: number): number {
    const total = Number(this.billAmount || 0);
    const totalShares = this.customSplitSum;
    if (total <= 0 || totalShares <= 0) return 0;
    return total * (Number(this.billCustomValues[userId] || 0) / totalShares);
  }

  // Save Shared Bill (Create or Update)
  saveSharedBill() {
    if (!this.billTitle.trim() || !this.billAmount || this.billAmount <= 0) {
      this.errorMessage = 'Please enter a valid purpose/description and bill amount.';
      return;
    }
    if (!this.billCategoryId) {
      this.errorMessage = 'Please select a category.';
      return;
    }
    if (this.billSelectedMemberIds.length === 0) {
      this.errorMessage = 'Please select at least one member to split with.';
      return;
    }

    // Build custom splits payload
    const splitsPayload: ExpenseSplitInput[] = this.billSelectedMemberIds.map(uid => {
      if (this.billSplitMethod === 'EQUAL') {
        return { user_id: uid, split_value: 1 };
      }
      return {
        user_id: uid,
        split_value: Number(this.billCustomValues[uid] || 0)
      };
    });

    if (this.billSplitMethod === 'EXACT') {
      if (Math.abs(this.customSplitSum - Number(this.billAmount)) > 0.02) {
        this.errorMessage = `Exact split total (₹${this.customSplitSum.toFixed(2)}) must equal the bill amount (₹${Number(this.billAmount).toFixed(2)}).`;
        return;
      }
    } else if (this.billSplitMethod === 'PERCENT') {
      if (Math.abs(this.customSplitSum - 100) > 0.1) {
        this.errorMessage = `Percentages must sum to 100% (currently ${this.customSplitSum.toFixed(1)}%).`;
        return;
      }
    } else if (this.billSplitMethod === 'SHARES') {
      if (this.customSplitSum <= 0) {
        this.errorMessage = 'Total shares must be greater than zero.';
        return;
      }
    }

    this.isSaving = true;
    this.errorMessage = '';

    if (this.isEditingBill && this.editingExpenseId) {
      const isoDate = this.billDate ? `${this.billDate}T12:00:00Z` : undefined;
      this.expenseService.updateExpense(this.editingExpenseId, {
        title: this.billTitle.trim(),
        amount: Number(this.billAmount),
        date: isoDate,
        category_id: Number(this.billCategoryId),
        payer_id: Number(this.billPayerId || this.authService.currentUser()?.id),
        split_method: this.billSplitMethod,
        notes: this.billNotes.trim() || undefined,
        splits: splitsPayload
      }).subscribe({
        next: () => {
          this.isSaving = false;
          this.showBillModal = false;
          this.showToast(`Updated shared bill '${this.billTitle.trim()}'`);
          this.loadBalances();
          this.loadExpenses();
          this.loadActivity();
        },
        error: err => {
          this.isSaving = false;
          this.errorMessage = err.error?.detail || 'Failed to update shared bill';
        }
      });
      return;
    }

    // Creating new shared bill (single or multi-month split)
    const months = this.billSplitAcrossMonths ? Math.max(2, Number(this.billInstallmentMonths)) : 1;
    const baseDate = this.billDate ? new Date(`${this.billDate}T12:00:00`) : new Date();
    const totalAmt = Number(this.billAmount);
    const installmentAmt = Math.round((totalAmt / months) * 100) / 100;

    const requests = [];
    for (let i = 0; i < months; i++) {
      const d = new Date(baseDate);
      d.setMonth(d.getMonth() + i);
      const amt = i === months - 1
        ? Math.round((totalAmt - installmentAmt * (months - 1)) * 100) / 100
        : installmentAmt;

      // Scale EXACT splits proportionally for multi-month bills
      let monthSplits = splitsPayload;
      if (months > 1 && this.billSplitMethod === 'EXACT') {
        const ratio = amt / totalAmt;
        let running = 0;
        monthSplits = splitsPayload.map((s, idx) => {
          const val = idx === splitsPayload.length - 1
            ? Math.round((amt - running) * 100) / 100
            : Math.round(((s.split_value || 0) * ratio) * 100) / 100;
          running += val;
          return { user_id: s.user_id, split_value: val };
        });
      }

      const title = months > 1
        ? `${this.billTitle.trim()} (${i + 1}/${months})`
        : this.billTitle.trim();

      requests.push(this.expenseService.createExpense({
        title,
        amount: amt,
        date: d.toISOString(),
        category_id: Number(this.billCategoryId),
        payer_id: Number(this.billPayerId || this.authService.currentUser()?.id),
        group_id: this.groupId,
        split_method: this.billSplitMethod,
        notes: this.billNotes.trim() || undefined,
        splits: monthSplits
      }));
    }

    forkJoin(requests).subscribe({
      next: () => {
        this.isSaving = false;
        this.showBillModal = false;
        const perPerson = this.perPersonPreviewAmount.toFixed(2);
        this.showToast(
          months > 1
            ? `Added '${this.billTitle.trim()}' split across ${months} months!`
            : `Added bill '${this.billTitle.trim()}' (Split between ${this.billSelectedMemberIds.length} member${this.billSelectedMemberIds.length > 1 ? 's' : ''}: ₹${perPerson} each)`
        );
        this.loadBalances();
        this.loadExpenses();
        this.loadActivity();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to save shared bill';
      }
    });
  }

  // Custom Category Modal
  openCategoryModal() {
    this.newCategoryName = '';
    this.newCategoryColor = '#6366f1';
    this.errorMessage = '';
    this.showCategoryModal = true;
  }

  saveCustomCategory() {
    if (!this.newCategoryName.trim()) {
      this.errorMessage = 'Please enter a category name.';
      return;
    }
    this.isSaving = true;
    this.expenseService.createCategory({
      name: this.newCategoryName.trim(),
      icon: 'receipt',
      color: this.newCategoryColor,
      group_id: this.groupId
    }).subscribe({
      next: created => {
        this.isSaving = false;
        this.showCategoryModal = false;
        this.loadCategories(created.id);
        this.showToast(`Created category '${created.name}'`);
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to create category';
      }
    });
  }

  // Detailed Split Breakdown Modal
  openMemberBreakdown(card: MemberSpendCard) {
    this.selectedMemberForBreakdown = card;
    this.recomputeModalLists();
    this.showSplitBreakdownModal = true;
  }

  // Category Details Modal
  openCategoryDetails(card: CategorySpendCard) {
    this.selectedCategoryForDetails = card;
    this.recomputeModalLists();
    this.showCategoryDetailsModal = true;
  }

  filterTableBySelectedCategory() {
    if (this.selectedCategoryForDetails) {
      this.filterCategoryId = this.selectedCategoryForDetails.categoryId;
      this.currentPage = 1;
      this.showCategoryDetailsModal = false;
      this.recomputeViewState();
    }
  }

  enterBillForSelectedCategory() {
    const catId = this.selectedCategoryForDetails?.categoryId;
    this.showCategoryDetailsModal = false;
    this.openNewBillModal(catId);
  }

  // Settlement Actions
  openSettleModal(transfer: SuggestedTransfer) {
    this.settlePayerId = transfer.payer_id;
    this.settlePayeeId = transfer.payee_id;
    this.settleAmount = transfer.amount;
    this.settlePayerName = transfer.payer_name;
    this.settlePayeeName = transfer.payee_name;
    this.settleProof = '';
    this.settleProofImage = '';
    this.settleProofFilename = '';
    this.errorMessage = '';
    this.showSettleModal = true;
  }

  settleMemberFromBreakdown(memberId: number) {
    if (!this.balances) return;
    const match = this.balances.suggested_transfers.find(
      t => t.payer_id === memberId || t.payee_id === memberId
    );
    if (match) {
      this.showSplitBreakdownModal = false;
      this.openSettleModal(match);
    }
  }

  hasSuggestedTransferForMember(memberId: number): boolean {
    if (!this.balances) return false;
    return this.balances.suggested_transfers.some(
      t => t.payer_id === memberId || t.payee_id === memberId
    );
  }

  onSettleScreenshotSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.isUploadingScreenshot = true;
      this.settlementService.uploadProof(file).subscribe({
        next: res => {
          this.settleProofImage = res.proof_image_url;
          this.settleProofFilename = file.name;
          this.isUploadingScreenshot = false;
        },
        error: err => {
          this.isUploadingScreenshot = false;
          alert(err.error?.detail || 'Failed to upload screenshot');
        }
      });
    }
  }

  removeSettleScreenshot() {
    this.settleProofImage = '';
    this.settleProofFilename = '';
  }

  viewProof(url: string) {
    this.proofViewerUrl = url;
    this.showProofViewer = true;
  }

  submitSettlement() {
    this.isSaving = true;
    this.settlementService.recordSettlement({
      group_id: this.groupId,
      payer_id: this.settlePayerId,
      payee_id: this.settlePayeeId,
      amount: this.settleAmount,
      payment_method: this.settleMethod,
      proof_note: this.settleProof || undefined,
      proof_image_url: this.settleProofImage || undefined,
      status: 'COMPLETED'
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showSettleModal = false;
        this.settleProofImage = '';
        this.settleProofFilename = '';
        this.showToast('Settlement payment recorded!');
        this.loadBalances();
        this.loadActivity();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to record settlement';
      }
    });
  }

  // Delete Bill
  deleteExpense(id: number) {
    if (confirm('Delete this shared bill from the group?')) {
      this.expenseService.deleteExpense(id).subscribe({
        next: () => {
          this.showToast('Shared bill deleted');
          this.loadBalances();
          this.loadExpenses();
          this.loadActivity();
        },
        error: err => {
          alert(err.error?.detail || 'Failed to delete shared bill');
        }
      });
    }
  }

  // Export CSV / Print PDF
  exportCsv() {
    window.open(this.expenseService.exportCsvUrl(this.groupId), '_blank');
  }

  printStatement() {
    window.print();
  }

  // Members & Group Management
  addMember() {
    if (!this.addUserId) return;
    this.isSaving = true;
    this.groupService.addMember(this.groupId, this.addUserId).subscribe({
      next: () => {
        this.isSaving = false;
        this.showAddMemberModal = false;
        this.addUserId = null;
        this.showToast('Member added to workspace');
        this.loadAll();
      },
      error: err => {
        this.isSaving = false;
        this.errorMessage = err.error?.detail || 'Failed to add member';
      }
    });
  }

  get isAdmin(): boolean {
    if (!this.group || !this.authService.currentUser()) return false;
    const currentUserId = this.authService.currentUser()!.id;
    if (this.group.created_by_id === currentUserId) return true;
    const member = this.group.members.find(m => m.user_id === currentUserId);
    return member?.role === 'admin';
  }

  deleteGroup() {
    if (!this.group) return;
    const label = this.isTripMode ? 'Trip' : 'Room';
    if (confirm(`Are you sure you want to dissolve ${label} "${this.group.name}"? This action cannot be undone and will delete all shared bills.`)) {
      this.isSaving = true;
      this.groupService.deleteGroup(this.groupId).subscribe({
        next: () => {
          this.isSaving = false;
          this.router.navigate(['/groups']);
        },
        error: err => {
          this.isSaving = false;
          alert(err.error?.detail || 'Failed to delete group');
        }
      });
    }
  }

  removeMember(memberUserId: number, memberName: string) {
    if (confirm(`Are you sure you want to remove ${memberName} from this group?`)) {
      this.groupService.removeMember(this.groupId, memberUserId).subscribe({
        next: () => {
          this.showToast(`Removed ${memberName}`);
          this.loadAll();
        },
        error: err => {
          alert(err.error?.detail || 'Failed to remove member');
        }
      });
    }
  }

  private showToast(msg: string) {
    this.toastMessage = msg;
    setTimeout(() => {
      if (this.toastMessage === msg) {
        this.toastMessage = '';
      }
    }, 4500);
  }
}
