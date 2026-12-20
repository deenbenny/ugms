// Invented sample data for development. Run: npm run seed:demo  (does nothing if families already exist)
import { db } from './db.js'
import { regions, INCHARGES, donorTypes } from './lookups.js'
const REGIONS = regions(), DONOR_TYPES = donorTypes()

const has = async (t) => (await db.get(`SELECT COUNT(*) c FROM ${t}`)).c > 0
const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10) // YYYY-MM-DD, n days back
const first = ['Asha', 'Bala', 'Chitra', 'Dev', 'Esther', 'Farah', 'Gopal', 'Hema', 'Isaac', 'Jaya', 'Kiran', 'Lata', 'Manoj', 'Nila', 'Omar']
const last = ['Kumar', 'Raj', 'Das', 'Nair', 'Pillai', 'Samuel', 'Thomas', 'Iyer']
const pick = (a, i) => a[i % a.length]

if (!(await has('families'))) {
  await db.tx(async (t) => {
    for (let i = 1; i <= 24; i++) {
      const nm = `${pick(first, i)} ${pick(last, i * 3)}`
      const fid = (await t.run('INSERT INTO families (family_number,name,region,contact,incharge) VALUES (?,?,?,?,?)',
        `UFM${String(i).padStart(5, '0')}`, nm, pick(REGIONS, i), `90000${String(10000 + i)}`, pick(INCHARGES, i))).lastInsertRowid
      await t.run('INSERT INTO members (donor_number,family_id,name,contact,incharge,membership_date) VALUES (?,?,?,?,?,?)',
        `UM${String(i).padStart(5, '0')}`, fid, `${pick(['Mr.', 'Mrs.', 'Ms.'], i)} ${nm}`, `90000${String(10000 + i)}`, pick(INCHARGES, i), ago(i * 9))
    }
    const orgs = ['Grace Community Trust', 'Hope Ministries', 'Lakeview Church']
    for (const [i, n] of orgs.entries()) {
      await t.run('INSERT INTO organizations (donor_number,name,region,donor_type,contact,incharge,created_by,membership_date) VALUES (?,?,?,?,?,?,?,?)',
        `II${String(i + 1).padStart(5, '0')}`, n, pick(REGIONS, i), pick(DONOR_TYPES, i + 1), `80000${String(20000 + i)}`, pick(INCHARGES, i), 'seed', ago(i * 30))
    }
  })
}

// Programs, donations, deposits, events, activities (invented).
if (!(await has('programs'))) {
  await db.tx(async (t) => {
    const progs = [['Children Program', 'Support for children'], ['Construction & Renovation', ''], ['General Ministry', 'Day-to-day ministry costs'], ['Others', '']]
    for (const [i, [n, d]] of progs.entries()) await t.run('INSERT INTO programs (name,description,incharge) VALUES (?,?,?)', n, d, pick(INCHARGES, i))
    const subs = [[1, 'VBS Camp', '2026-27', 50000], [1, 'School Kits', '2026-27', 80000], [2, 'Hall Construction', '2026-27', 500000], [2, 'Roof Repair', '2025-26', 120000], [3, 'Vehicle Fund', '2026-27', 200000], [3, 'Staff Support', '2026-27', 150000], [4, 'Board Subscription', '2026-27', 30000]]
    for (const [i, [p, n, fy, b]] of subs.entries()) await t.run('INSERT INTO sub_programs (program_id,name,incharge,fiscal_year,budget_paise) VALUES (?,?,?,?,?)', p, n, pick(INCHARGES, i), fy, b * 100)
    await t.run('UPDATE sub_programs SET active=0 WHERE name=?', 'Roof Repair')
    const me = (await t.get('SELECT email FROM users ORDER BY id LIMIT 1'))?.email || 'seed'
    const pay = ['Cash', 'UPI', 'Cheque', 'DD', 'Online Transfer']
    for (let i = 1; i <= 30; i++) {
      const m = (i % 24) + 1, type = pick(pay, i), ref = ['Cheque', 'DD'].includes(type)
      const id = (await t.run(`INSERT INTO donations (receipt_number,donation_date,member_id,incharge,payment_type,reference_no,cheque_date,amount_paise,status,created_by,scan_file)
        VALUES (?,?,?,?,?,?,?,?,?,?,'')`, `IRN${String(i).padStart(8, '0')}`, ago(i * 2), m, pick(INCHARGES, i), type, ref ? `CH${1000 + i}` : '', ref ? '2026-01-15' : '', (i * 500 + 500) * 100, i <= 20 ? 'Approved' : 'Pending', me)).lastInsertRowid
      await t.run('INSERT INTO donation_lines (donation_id,sub_program_id,amount_paise) VALUES (?,?,?)', id, (i % 6) + 1 === 4 ? 5 : (i % 6) + 1, (i * 500 + 500) * 100)
    }
    const cash = await t.all("SELECT id, amount_paise FROM donations WHERE payment_type='Cash' AND status='Approved' ORDER BY id LIMIT 2")
    const did = (await t.run('INSERT INTO deposits (deposit_number,deposit_date,reference,account_name,bank,payment_type,amount_paise,status,created_by) VALUES (?,?,?,?,?,?,?,?,?)',
      'IDN40001', ago(3), 'REF-001', 'Main Account - 000000001', 'Sample Bank - Main Branch', 'Cash', cash.reduce((a, c) => a + c.amount_paise, 0), 'Approved', me)).lastInsertRowid
    for (const c of cash) await t.run('INSERT INTO deposit_items VALUES (?,?)', did, c.id)
    const ev = 'INSERT INTO events (title,description,user_email,region,start_date,end_date,start_time,end_time,recurring,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)'
    await t.run(ev, 'Monthly Prayer Meeting', 'Open to all members', me, 'Erode', '2027-01-05', '2027-12-05', '18:00', '19:30', 'Monthly', me)
    await t.run(ev, 'Annual Day', '', me, 'Chennai', '2027-02-14', '', '10:00', '16:00', 'Once', me)
    const act = 'INSERT INTO activities (title,description,assigned_by,assigned_to,due_date,status) VALUES (?,?,?,?,?,?)'
    await t.run(act, 'Call new members', 'Welcome call to this month\'s new members', 'demo.manager@example.com', me, '2027-01-10', 'Pending')
    await t.run(act, 'Collect cheque scans', '', 'demo.manager@example.com', me, '2027-01-03', 'Pending')
    await t.run(act, 'Prepare VBS budget', 'Draft for review', me, 'demo.staff@example.com', '2027-01-20', 'Pending')
    await t.run(act, 'Update donor list', '', me, 'demo.staff@example.com', '', 'Completed')
  })
}
console.log('seeded demo data')
await db.close()
