interface AllocationInput {
  amount: number;
  payment?: { status: string } | null;
}

interface InvoiceMetricInput {
  id: string;
  invoiceNumber: string;
  issueDate: Date | string;
  totalAmount: number;
  paidAmount: number;
  status: string;
  client?: { businessName: string } | null;
  allocations?: AllocationInput[];
}

interface PaymentMetricInput {
  id: string;
  amount: number;
  status: string;
}

export interface FinanceSummary {
  totalInvoiced: number;
  cashReceived: number;
  outstanding: number;
  paidInvoicesAmount: number;
  activeInvoicesCount: number;
  paidInvoicesCount: number;
  pendingInvoicesCount: number;
  directSettledInvoices: Array<{
    id: string;
    invoiceNumber: string;
    businessName: string;
    issueDate: Date | string;
    amount: number;
    status: string;
  }>;
}

/**
 * Computes reconciled financial metrics across payments and invoices.
 * Counts both completed Payment records and any paidAmount already recorded
 * directly on invoices (e.g. legacy/migrated paid invoices without Payment rows)
 * without double-counting allocated payments.
 */
export function computeFinanceMetrics(
  invoices: InvoiceMetricInput[],
  payments: PaymentMetricInput[]
): FinanceSummary {
  const activeInvoices = invoices.filter((i) => i.status !== "CANCELLED");

  const totalInvoiced = activeInvoices.reduce((acc, i) => acc + (i.totalAmount || 0), 0);

  const outstanding = activeInvoices
    .filter((i) => i.status !== "PAID")
    .reduce((acc, i) => acc + Math.max(0, (i.totalAmount || 0) - (i.paidAmount || 0)), 0);

  const paidInvoicesAmount = activeInvoices.reduce((acc, i) => acc + (i.paidAmount || 0), 0);

  const completedPaymentsSum = payments
    .filter((p) => p.status === "COMPLETED")
    .reduce((acc, p) => acc + (p.amount || 0), 0);

  let unallocatedPaidOnInvoices = 0;
  const directSettledInvoices: FinanceSummary["directSettledInvoices"] = [];

  for (const inv of activeInvoices) {
    const allocatedSum = (inv.allocations || [])
      .filter((a) => !a.payment || a.payment.status === "COMPLETED")
      .reduce((sum, a) => sum + (a.amount || 0), 0);

    const unallocated = Math.max(0, (inv.paidAmount || 0) - allocatedSum);
    if (unallocated > 0) {
      unallocatedPaidOnInvoices += unallocated;
      directSettledInvoices.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        businessName: inv.client?.businessName || "Client",
        issueDate: inv.issueDate,
        amount: unallocated,
        status: inv.status,
      });
    }
  }

  const cashReceived = completedPaymentsSum + unallocatedPaidOnInvoices;
  const paidInvoicesCount = activeInvoices.filter((i) => i.status === "PAID").length;
  const pendingInvoicesCount = activeInvoices.filter(
    (i) => i.status !== "PAID" && Math.max(0, i.totalAmount - i.paidAmount) > 0
  ).length;

  return {
    totalInvoiced,
    cashReceived,
    outstanding,
    paidInvoicesAmount,
    activeInvoicesCount: activeInvoices.length,
    paidInvoicesCount,
    pendingInvoicesCount,
    directSettledInvoices,
  };
}
