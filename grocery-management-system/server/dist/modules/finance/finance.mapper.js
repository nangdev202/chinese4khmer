import { num } from "../../lib/db.js";
export const transactionInclude = { cashAccount: { select: { id: true, accountName: true } }, creator: { select: { fullName: true } } };
export const toCashTransaction = (row) => ({
    id: row.id.toString(),
    account: { id: row.cashAccount.id.toString(), name: row.cashAccount.accountName },
    type: row.transactionType,
    direction: row.direction,
    amount: num(row.amount),
    currencyCode: row.currencyCode,
    amountKhr: num(row.amountKhr),
    description: row.description,
    referenceType: row.referenceType,
    referenceId: row.referenceId?.toString() ?? null,
    transactionAt: row.transactionAt.toISOString(),
    createdBy: row.creator.fullName,
});
//# sourceMappingURL=finance.mapper.js.map