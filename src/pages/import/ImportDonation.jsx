import { useRef, useState } from 'react'
import { Info, ChevronDown, Download, FileSearch, UploadCloud, ShieldCheck, Upload } from 'lucide-react'
import { download, postFile } from '../../api'
import { PageHeader, Panel } from '../../components/ui'
import { Tabs } from '../../components/ui2'

const MAX_MB = 50
const INSTRUCTIONS = {
  manual: [
    'In the validation section, select the .csv file and validate the file.',
    'Create a folder named Receipt and save your Receipt Images.',
    'The names of the Receipt images saved in the Receipt folder should be same as the Receipt number to be entered in the CSV file.',
    'DonationDate should be in DD/MM/YYYY format.',
    "Donation amount shouldn't be Zero.",
    'For multiple donation in single receipt all details should be same except subprogram and program.',
    'Multiple donation accepts only one receipt image / document.',
    'All information are mandatory in the CSV file except TransactionNumber (required for Cheque and DD, which also need ChequeDate).',
    'Make sure that your zip file contains the Receipt folder and the CSV file.',
    'Now you can upload your Zip file.',
  ],
  digital: [
    'Download the sample .csv file and keep the header row exactly as it is.',
    'DonationDate should be in DD/MM/YYYY format.',
    'PaymentType must be UPI or Online Transfer, and TransactionNumber is required.',
    "Donation amount shouldn't be Zero.",
    'Each row creates its own receipt; the receipt number is generated automatically.',
    'Validate the file first, then upload it.',
  ],
}

function Step({ n, icon: Icon, title, text, note, children }) {
  return (
    <div className="bg-white dark:bg-slate-800 shadow border-t-4 border-brand p-6 flex flex-col text-center">
      <div className="w-16 h-16 rounded-full bg-indigo-50 text-brand flex items-center justify-center mx-auto mb-5"><Icon size={26} /></div>
      <h3 className="font-semibold text-sm mb-2">Step-{n}. {title}</h3>
      <p className="text-sm text-slate-600 dark:text-slate-300">{text}</p>
      {note && <p className="text-xs text-left mt-6">{note}</p>}
      <div className="mt-auto pt-6 text-left">{children}</div>
    </div>
  )
}

function FilePick({ file, onChange, accept }) {
  const ref = useRef(null)
  return (
    <div className="flex items-center gap-3 border border-slate-200 dark:border-slate-600 px-2 py-2 mb-3 text-sm">
      <button type="button" onClick={() => ref.current.click()} className="bg-indigo-50 text-brand rounded px-3 py-1.5 text-xs font-medium shrink-0">Choose File</button>
      <span className="text-slate-500 truncate">{file ? file.name : 'No file chosen'}</span>
      <input ref={ref} type="file" accept={accept} className="sr-only" aria-label="Choose file" onChange={(e) => onChange(e.target.files?.[0] || null)} />
    </div>
  )
}
const Btn = ({ icon: Icon, children, ...p }) => <button {...p} className="w-full flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded py-3"><Icon size={16} />{children}</button>

export default function ImportDonation() {
  const [tab, setTab] = useState('manual')
  const [help, setHelp] = useState(false)
  const [csv, setCsv] = useState(null)
  const [final, setFinal] = useState(null)
  const [busy, setBusy] = useState('')
  const [validation, setValidation] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const manual = tab === 'manual'

  const reset = (t) => { setTab(t); setCsv(null); setFinal(null); setValidation(null); setResult(null); setError(''); setHelp(false) }
  const guard = (file) => (file && file.size > MAX_MB * 1024 * 1024 ? (setError(`File is too large (max ${MAX_MB} MB).`), false) : true)
  const run = async (kind, file, path, onData) => {
    if (!file || !guard(file)) return
    setError(''); setBusy(kind)
    try { const r = await postFile(path, file); onData(r) } catch (e) { setError(e.message || 'Request failed.') }
    setBusy('')
  }
  const validate = () => { setResult(null); run('validate', csv, `/api/import/donations/validate?type=${tab}`, ({ ok, data }) => (ok ? setValidation(data) : setError(data.error || 'Validation failed.'))) }
  const upload = () => { setValidation(null); run('upload', final, `/api/import/donations?type=${tab}`, ({ ok, data }) => { if (ok) setResult(data); else if (data.errors) setValidation(data); else setError(data.error || 'Import failed.') }) }
  const sample = () => download(`/api/import/donations/sample?type=${tab}`, manual ? 'manual-donation-sample.zip' : 'digital-donation-sample.csv').catch((e) => setError(e.message))
  const copyAll = () => navigator.clipboard?.writeText(result.receipts.join('\n'))

  return (
    <>
      <PageHeader title="Import Donation" desc="Import page which helps you to bulk import donations" crumb="Import" />
      <Panel className="!p-0">
        <Tabs value={tab} onChange={reset} tabs={[['manual', 'Manual Donation'], ['digital', 'Digital Donation']]} />
        <div className="p-6">
          <div className="border border-slate-200 dark:border-slate-700 mb-6">
            <div className="flex items-center gap-4 px-4 py-4">
              <span className="w-10 h-10 rounded-full bg-indigo-50 text-brand flex items-center justify-center shrink-0"><Info size={18} /></span>
              <p className="flex-1 text-sm">To import {tab} donation please upload a {manual ? 'ZIP' : '.csv'} file and <button className="text-brand font-medium" onClick={() => setHelp(true)}>click here</button> to see in detail.</p>
              <button aria-label="Toggle instructions" aria-expanded={help} onClick={() => setHelp(!help)} className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center"><ChevronDown size={16} className={help ? 'rotate-180' : ''} /></button>
            </div>
            {help && (
              <div className="px-6 pb-5 text-sm">
                <p className="font-semibold mb-2">Import Donation Instructions:</p>
                <ol className="list-decimal pl-5 space-y-1">{INSTRUCTIONS[tab].map((t) => <li key={t}>{t}</li>)}</ol>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <Step n={1} icon={Download} title={`Download Sample ${manual ? 'ZIP' : '.csv'} File${manual ? ' for uploading.' : ' for uploading.'}`} text={`Download the sample ${manual ? 'ZIP' : '.csv'} file to understand the required format for uploading.`}>
              <Btn icon={Download} onClick={sample}>Download Sample {manual ? 'ZIP' : '.csv'} File</Btn>
            </Step>
            <Step n={2} icon={FileSearch} title={`Validate ${manual ? 'Manual' : 'Digital'} Donation File (.csv).`} text={`Select and validate the ${tab} donation (.csv) file to ensure data accuracy.`}>
              <FilePick file={csv} onChange={(f) => { setCsv(f); setValidation(null) }} accept=".csv,text/csv" />
              <Btn icon={ShieldCheck} disabled={!csv || !!busy} onClick={validate}>{busy === 'validate' ? 'Validating…' : 'Validate & Submit'}</Btn>
            </Step>
            <Step n={3} icon={UploadCloud} title="Upload File." text={manual ? 'Upload the ZIP file containing the CSV and Receipt folder.' : 'Upload the validated .csv file for processing.'} note={`Note: Maximum file size is ${MAX_MB} MB.`}>
              <FilePick file={final} onChange={(f) => { setFinal(f); setResult(null) }} accept={manual ? '.zip,application/zip' : '.csv,text/csv'} />
              <Btn icon={Upload} disabled={!final || !!busy} onClick={upload}>{busy === 'upload' ? 'Uploading…' : 'Upload Final'}</Btn>
            </Step>
          </div>

          <div aria-live="polite">
            {error && <p role="alert" className="mt-6 text-sm text-red-600 border border-red-200 bg-red-50 rounded px-4 py-3">{error}</p>}
            {validation && (
              <div className={`mt-6 border rounded p-4 text-sm ${validation.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                {validation.ok ? <p className="font-medium">The file is valid: {validation.receipts} receipt{validation.receipts === 1 ? '' : 's'} ready to import.{manual && validation.imagesChecked === false ? ' Receipt images are checked when you upload the ZIP.' : ''}</p> : (
                  <>
                    <p className="font-semibold mb-2">{validation.total_errors} error{validation.total_errors === 1 ? '' : 's'} found. Nothing was imported.</p>
                    <ul className="space-y-1 max-h-64 overflow-y-auto">{validation.errors.map((e, i) => <li key={i}>{e.row ? `Row ${e.row}: ` : ''}{e.message}</li>)}</ul>
                    {validation.total_errors > validation.errors.length && <p className="mt-2">…and {validation.total_errors - validation.errors.length} more.</p>}
                  </>
                )}
              </div>
            )}
            {result && (
              <div className="mt-6 border border-slate-200 dark:border-slate-700 rounded p-4 text-sm">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold">Receipt Numbers <span className="font-normal text-slate-500">({result.created} imported)</span></h2>
                  <button onClick={copyAll} className="text-brand font-medium text-sm">Copy All</button>
                </div>
                <p className="break-words">{result.receipts.join(', ')}</p>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </>
  )
}
