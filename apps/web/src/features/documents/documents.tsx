import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Eye, FileText, ImageIcon, LockKeyhole, Trash2, Upload, X } from 'lucide-react';
import {
  MAX_DOCUMENT_BYTES, MAX_DOCUMENTS_PER_USER, documentCategories, documentCategoryLabels, documentCategorySchema, documentMimeTypes, documentNameSchema,
  type DocumentCategory, type DocumentMimeType, type DocumentSummary, type UserProfile,
} from '@laado/contracts';
import { api, queryClient } from '../../lib/api';
import { Button, Feedback, Field } from '../../components/ui';

const typeLabels: Record<DocumentMimeType, string> = { 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG' };
const extensions: Record<DocumentMimeType, RegExp> = { 'application/pdf': /\.pdf$/i, 'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function fileProblem(file: File): string | undefined {
  if (!(documentMimeTypes as readonly string[]).includes(file.type)) return 'Only PDF, JPG and PNG files are supported.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_DOCUMENT_BYTES) return `This file is larger than ${formatBytes(MAX_DOCUMENT_BYTES)}.`;
  return undefined;
}
function refresh() {
  void queryClient.invalidateQueries({ queryKey: ['documents'] });
  void queryClient.invalidateQueries({ queryKey: ['activity'] });
}
// The server validated the stored bytes against this type, so the type is taken from metadata rather than the response.
function typedBlob(blob: Blob, item: DocumentSummary) {
  return new Blob([blob], { type: item.mimeType });
}
function save(blob: Blob, item: DocumentSummary) {
  const url = URL.createObjectURL(typedBlob(blob, item));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = extensions[item.mimeType].test(item.name) ? item.name : `${item.name}.${typeLabels[item.mimeType].toLowerCase()}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function UploadForm() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('OTHER');
  const [fileError, setFileError] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const mutation = useMutation({
    mutationFn: (upload: { file: File; name: string; category: DocumentCategory }) => api.uploadDocument(upload.file, upload),
    onSuccess: () => {
      setFile(null);
      setName('');
      if (input.current) input.current.value = '';
      refresh();
    },
  });
  function choose(next: File | null) {
    mutation.reset();
    setFile(next);
    setName(next?.name ?? '');
    setFileError(next ? fileProblem(next) : undefined);
    setNameError(undefined);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = file ? fileProblem(file) : 'Choose a file to add.';
    const parsedName = documentNameSchema.safeParse(name);
    setFileError(problem);
    setNameError(file && !parsedName.success ? parsedName.error.issues[0]?.message : undefined);
    if (!file || problem || !parsedName.success) return;
    mutation.mutate({ file, name: parsedName.data, category });
  }
  return <section className="settings-card"><div className="settings-heading"><span className="milestone-icon"><Upload size={20} /></span><div><h2>Add a document</h2><p>PDF, JPG or PNG, up to {formatBytes(MAX_DOCUMENT_BYTES)}. Originals are stored privately, exactly as you upload them.</p></div></div>
    <form className="upload-form" onSubmit={submit} noValidate>
      <Field ref={input} label="Choose a file" type="file" accept={documentMimeTypes.join(',')} onChange={(event) => choose(event.target.files?.[0] ?? null)} error={fileError} />
      <Field label="Document name" value={name} maxLength={160} onChange={(event) => { setName(event.target.value); setNameError(undefined); }} error={nameError} hint="Shown in your vault. Defaults to the file name." />
      <div className="field"><label htmlFor="document-category">Category</label>
        <select id="document-category" value={category} onChange={(event) => setCategory(documentCategorySchema.parse(event.target.value))}>
          {documentCategories.map((value) => <option key={value} value={value}>{documentCategoryLabels[value]}</option>)}
        </select>
      </div>
      <div className="upload-submit"><Feedback error={mutation.error} message={mutation.data ? `“${mutation.data.name}” is safely stored.` : undefined} />
        <Button type="submit" busy={mutation.isPending}><Upload size={16} /> Add to vault</Button></div>
    </form>
  </section>;
}

function PreviewDialog({ item, onClose }: { item: DocumentSummary; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Private bytes are held only while the preview is open.
  const content = useQuery({ queryKey: ['document-content', item.id], queryFn: () => api.documentContent(item.id), gcTime: 0, staleTime: 0 });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useEffect(() => {
    if (!content.data) return undefined;
    const next = URL.createObjectURL(typedBlob(content.data, item));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [content.data, item]);
  return <dialog ref={dialog} className="preview-dialog" aria-labelledby="preview-title" onClose={onClose}>
    <header><h2 id="preview-title">{item.name}</h2><Button variant="ghost" aria-label="Close preview" onClick={() => dialog.current?.close()}><X size={18} /></Button></header>
    <div className="preview-body">
      {content.isPending && <p role="status">Opening your document...</p>}
      {content.isError && <Feedback error={content.error} />}
      {url && (item.mimeType === 'application/pdf'
        ? <iframe src={url} title={`Preview of ${item.name}`} />
        : <img src={url} alt={`Preview of ${item.name}`} />)}
    </div>
  </dialog>;
}

function DocumentRow({ item, timezone, onPreview }: { item: DocumentSummary; timezone: string; onPreview: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const download = useMutation({ mutationFn: async () => save(await api.documentContent(item.id), item) });
  const remove = useMutation({ mutationFn: () => api.deleteDocument(item.id), onSuccess: refresh });
  const added = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: timezone }).format(new Date(item.createdAt));
  return <li className="document-row">
    <span className="milestone-icon">{item.mimeType === 'application/pdf' ? <FileText size={20} /> : <ImageIcon size={20} />}</span>
    <div className="document-main"><span className="document-name">{item.name}</span>
      <span className="document-meta">{documentCategoryLabels[item.category]} · {typeLabels[item.mimeType]} · {formatBytes(item.sizeBytes)} · Added <time dateTime={item.createdAt}>{added}</time></span></div>
    {confirming
      ? <div className="document-actions" role="group" aria-label={`Delete ${item.name}?`}><span className="document-confirm">Delete permanently?</span>
        <Button variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>Yes, delete</Button>
        <Button variant="ghost" disabled={remove.isPending} onClick={() => { setConfirming(false); remove.reset(); }}>Keep</Button></div>
      : <div className="document-actions">
        <Button variant="secondary" aria-label={`Preview ${item.name}`} onClick={onPreview}><Eye size={14} /> Preview</Button>
        <Button variant="secondary" aria-label={`Download ${item.name}`} busy={download.isPending} onClick={() => download.mutate()}><Download size={14} /> Download</Button>
        <Button variant="danger" aria-label={`Delete ${item.name}`} onClick={() => setConfirming(true)}><Trash2 size={14} /> Delete</Button></div>}
    <Feedback error={download.error ?? remove.error} />
  </li>;
}

export function DocumentsPage({ user }: { user: UserProfile }) {
  const documents = useQuery({ queryKey: ['documents', user.id], queryFn: api.documents });
  const [previewing, setPreviewing] = useState<DocumentSummary | null>(null);
  const total = documents.data?.reduce((sum, item) => sum + item.sizeBytes, 0) ?? 0;
  return <div className="documents-page">
    <div className="page-intro"><div><span className="eyebrow">YOUR PRIVATE VAULT</span><h1>The important things, in one place.</h1><p>Keep originals close. Only you can open them.</p></div><span className="outline-badge"><LockKeyhole size={14} /> PRIVATE TO YOU</span></div>
    <UploadForm />
    <section className="settings-card documents-card"><div className="card-heading"><h2>Your documents</h2>
      {documents.data && <span className="eyebrow">{documents.data.length} OF {MAX_DOCUMENTS_PER_USER} · {formatBytes(total).toUpperCase()}</span>}</div>
      {documents.isPending && <p role="status" className="empty-copy">Loading your documents...</p>}
      {documents.isError && <><Feedback error={documents.error} /><Button variant="secondary" onClick={() => void documents.refetch()}>Try again</Button></>}
      {documents.data?.length === 0 && <p className="empty-copy">Nothing here yet. Add your first document above.</p>}
      {documents.data && documents.data.length > 0 && <ul className="document-list" aria-label="Your documents">
        {documents.data.map((item) => <DocumentRow key={item.id} item={item} timezone={user.timezone} onPreview={() => setPreviewing(item)} />)}
      </ul>}
    </section>
    {previewing && <PreviewDialog key={previewing.id} item={previewing} onClose={() => setPreviewing(null)} />}
  </div>;
}
