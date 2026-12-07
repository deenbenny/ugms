import ReportPage from './ReportPage'

const from = { key: 'from', label: 'Start Date:', type: 'date', required: true }
const to = { key: 'to', label: 'End Date:', type: 'date', required: true }
const incharge = { key: 'incharge', label: 'Incharge:', type: 'select', options: 'incharges' }
const region = { key: 'region', label: 'Region:', type: 'select', options: 'regions' }
const payment = { key: 'payment_type', label: 'Payment Type:', type: 'select', options: 'payment_types' }

export const DonorReport = () => (
  <ReportPage title="Donor Report" desc="Donor report to list donors with their details" endpoint="donor"
    tabs={[['member', 'Family Member'], ['organization', 'Organization']]}
    filters={[{ key: 'from', label: 'Member Since (From):', type: 'date' }, { key: 'to', label: 'Member Since (To):', type: 'date' }, incharge, region,
      { key: 'donor_type', label: 'Donor Type:', type: 'select', options: 'donor_types' },
      { key: 'gender', label: 'Gender:', type: 'select', options: 'genders', tabs: ['member'] }, { key: 'magazine', label: 'Magazine:', type: 'select', options: 'magazines', tabs: ['member'] },
      { key: 'age_min', label: 'Age From:', type: 'number', tabs: ['member'] }, { key: 'age_max', label: 'Age To:', type: 'number', tabs: ['member'] }]} />
)
export const BirthdayReport = () => (
  <ReportPage title="Birthday & Wedding Report" desc="Upcoming birthdays and wedding anniversaries (compared by day and month)" endpoint="birthday"
    tabs={[['birthday', 'Birthday'], ['wedding', 'Wedding']]} filters={[from, to, incharge]} />
)
export const DonationReport = () => (
  <ReportPage title="Donation Report" desc="Approved donations grouped by donor, incharge, region or program" endpoint="donation"
    tabs={[['donor', 'Donor'], ['incharge', 'Incharge'], ['region', 'Region'], ['program', 'Program']]}
    filters={[from, to, payment, incharge, region, { key: 'program_id', label: 'Program:', type: 'select', options: 'programs', tabs: ['program'] }]} />
)
export const FamilyDonationReport = () => (
  <ReportPage title="Family Donation Report" desc="Approved donations by family, member or organization" endpoint="family-donation"
    tabs={[['family', 'Family'], ['member', 'Family Member'], ['organization', 'Organization'], ['inactive', 'No Donation']]} filters={[from, to, incharge, region]} />
)
export const DepositReport = () => (
  <ReportPage title="Deposit Report" desc="Approved bank deposits" endpoint="deposit" filters={[from, to, payment]} />
)
export const TallyReport = () => (
  <ReportPage title="Report For Tally" desc="Donation lines for the accounts team (new = from 01/04/2026, existing = before)" endpoint="tally"
    tabs={[['new', '2026-27 Onwards'], ['existing', 'Existing']]} filters={[from, to, payment]} />
)
export const CollectionBoxReport = () => (
  <ReportPage title="Collection Box Report" desc="Collection box allocations" endpoint="collection-box"
    filters={[from, to, incharge, { key: 'status', label: 'Status:', type: 'select', options: ['Active', 'Returned'] }]} />
)
