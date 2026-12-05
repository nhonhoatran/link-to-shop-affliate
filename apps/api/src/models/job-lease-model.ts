import { Schema, model } from 'mongoose';

export interface JobLeaseDoc {
  _id: string;
  owner: string;
  leaseUntil: Date;
}

const jobLeaseSchema = new Schema<JobLeaseDoc>(
  { _id: { type: String, required: true }, owner: { type: String, required: true }, leaseUntil: { type: Date, required: true } },
  { collection: 'job_leases', timestamps: false },
);

export const JobLeaseModel = model<JobLeaseDoc>('JobLease', jobLeaseSchema);
