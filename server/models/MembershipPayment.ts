import crypto from 'node:crypto';
import { BelongsTo, Column, DataType, ForeignKey, Model, PrimaryKey, Table } from 'sequelize-typescript';
import type { MembershipPaymentMethod, MembershipPlan } from '../../shared/membership.js';
import { Business } from './Business.js';
import { decimalColumn } from './decimal.js';

/** A membership payment an admin registered (cash or transfer, received outside the app). */
@Table({ tableName: 'membership_payments', updatedAt: false })
export class MembershipPayment extends Model {
  @PrimaryKey @Column({ type: DataType.STRING, defaultValue: () => crypto.randomUUID() }) id!: string;
  @ForeignKey(() => Business) @Column({ type: DataType.STRING, allowNull: false }) businessId!: string;

  @Column({ type: DataType.STRING, allowNull: false }) plan!: MembershipPlan;
  @Column(decimalColumn('amount', 12, 2, false)) amount!: number;
  @Column({ type: DataType.STRING, allowNull: false }) method!: MembershipPaymentMethod;
  /** The day the money was received. */
  @Column({ type: DataType.DATEONLY, allowNull: false }) paidAt!: string;
  /** Days this payment covers, both inclusive. */
  @Column({ type: DataType.DATEONLY, allowNull: false }) periodFrom!: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) periodUntil!: string;
  /** The business's plan and paid-until date before this payment: deleting the latest payment restores them. */
  @Column(DataType.STRING) previousPlan!: MembershipPlan | null;
  @Column(DataType.DATEONLY) previousPaidUntil!: string | null;
  @Column(DataType.STRING) note!: string | null;
  /** The admin who registered it; the name is kept in case the account is deleted. */
  @Column({ type: DataType.STRING, allowNull: false }) registeredById!: string;
  @Column({ type: DataType.STRING, allowNull: false }) registeredByName!: string;

  @BelongsTo(() => Business, { foreignKey: 'businessId', onDelete: 'CASCADE' }) business?: Business;
}
