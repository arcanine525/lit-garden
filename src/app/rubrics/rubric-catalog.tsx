'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Rubric, RubricCriterion, RubricLevel } from '../../server/rubrics/definition';
import { ActionDialog } from '../action-dialog';

const revisionKey = (rubric: Rubric) => `${rubric.id}:${rubric.revision}`;
const point = (value: string) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(value));
const newLevel = (score = ''): RubricLevel => ({ id: crypto.randomUUID(), score, description: '' });
const newCriterion = (): RubricCriterion => ({
  id: crypto.randomUUID(), label: '', group: '', max: '', levels: [newLevel(), newLevel('0')]
});

const standardLabels = ['Đoạn nghị luận xã hội','Đoạn nghị luận văn học','Bài nghị luận xã hội','Bài nghị luận văn học'];
function catalogOrder(a: Rubric, b: Rubric) {
  const rank = (item: Rubric) => {
    const index = standardLabels.indexOf(item.label);
    return index < 0 ? standardLabels.length : index;
  };
  return rank(a) - rank(b) || a.label.localeCompare(b.label,'vi') || b.revision - a.revision;
}

export function RubricCatalog({ initial, editable }: { initial: Rubric[]; editable: boolean }) {
  const router = useRouter();
  const rubrics = useMemo(() => [...initial].sort(catalogOrder), [initial]);
  const [refreshing, startRefresh] = useTransition();
  const [selected, setSelected] = useState(rubrics[0] ? revisionKey(rubrics[0]) : '');
  const [draft, setDraft] = useState<Rubric | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = saving || refreshing;
  const titleField = useRef<HTMLInputElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const reviseButton = useRef<HTMLButtonElement>(null);
  const rubricHeading = useRef<HTMLHeadingElement>(null);
  const editing = draft !== null;
  const returnTo = useRef<'create' | 'revise' | 'heading' | null>(null);
  const rubric = rubrics.find(item => revisionKey(item) === selected);
  const current = rubric && !rubric.retired && !rubrics.some(item => item.id === rubric.id && item.revision > rubric.revision);
  const scale = rubric && <span className="rubric-scale">Thang chuẩn {point(rubric.definition.max)} điểm</span>;

  useEffect(() => {
    if (editing) {
      titleField.current?.focus();
    } else if (returnTo.current) {
      const target = { create: createButton, revise: reviseButton, heading: rubricHeading }[returnTo.current];
      target.current?.focus();
      returnTo.current = null;
    }
  }, [editing, rubric]);

  function startNew() {
    returnTo.current = 'create';
    setMessage('');
    setDraft({ id: crypto.randomUUID(), revision: 0, label: '', retired: false,
      definition: { max: '', criteria: [newCriterion()] } });
  }

  async function change(action: 'create' | 'revise' | 'retire', target: Rubric) {
    setSaving(true);
    setMessage('');
    let failureMessage = 'Chưa lưu được rubric. Hãy thử lại.';
    try {
      const response = await fetch('/api/rubrics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: target.id, expectedRevision: target.revision,
          label: target.label, definition: target.definition })
      });
      if (!response.ok) {
        const { error } = await response.json();
        failureMessage = error === 'RUBRIC_CHANGED' ? 'Rubric đã thay đổi. Tải lại trang để xem phiên bản mới.' :
          error === 'INVALID_RUBRIC' ? 'Mỗi tiêu chí cần tên, mức điểm khác nhau, mô tả và điểm tối đa lớn hơn 0.' :
          failureMessage;
        throw Error(failureMessage);
      }
      const updated: Rubric = await response.json();
      returnTo.current = 'heading';
      startRefresh(() => {
        router.refresh();
        setSelected(revisionKey(updated));
        setDraft(null);
        setMessage(action === 'retire' ? 'Đã ngừng dùng rubric.' : 'Đã lưu phiên bản rubric.');
      });
    } catch {
      if (action === 'retire') throw Error(failureMessage);
      setMessage(failureMessage);
    } finally {
      setSaving(false);
    }
  }

  function editCriteria(criteria: RubricCriterion[]) {
    setDraft(value => value && { ...value, definition: { ...value.definition, criteria } });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft) void change(draft.revision ? 'revise' : 'create', draft);
  }

  return <>
    <div className="app-actions rubric-choices" role="group" aria-label="Bộ rubric">
      {rubrics.map(item => {
        const key = revisionKey(item);
        const revisions = editable && rubrics.some(other => other.id === item.id && other.revision !== item.revision);
        return <button type="button" key={key} aria-pressed={selected === key} disabled={busy || editing} onClick={() => {
          setSelected(key);
          setMessage('');
        }}>{item.label}{revisions ? ` · v${item.revision}` : ''}{item.retired ? ' · Đã ngừng dùng' : ''}</button>;
      })}
    </div>
    {!rubrics.length && !editing && <p>Chưa có rubric.</p>}
    {rubric && !editing && <section className={`app-panel rubric-definition${editable ? ' rubric-admin-definition' : ''}`} aria-labelledby="rubric-name" key={selected}>
      <header className="rubric-heading"><h2 ref={rubricHeading} tabIndex={-1} id="rubric-name">{rubric.label}</h2>
      {editable ? <div className="rubric-meta">{scale}
        <span className="rubric-revision">Phiên bản {rubric.revision}{rubric.retired ? ' · Đã ngừng dùng' : ''}</span>
      </div> : scale}</header>
      {editable && current && <div className="app-actions rubric-controls">
        <button type="button" ref={reviseButton} disabled={busy} onClick={() => {
          returnTo.current = 'revise'; setMessage(''); setDraft(rubric);
        }}>Tạo phiên bản mới</button>
        <ActionDialog trigger="Ngừng dùng" title={`Ngừng dùng rubric “${rubric.label}”?`}
          detail="Giáo viên sẽ không thể chọn rubric này cho bài mới. Các bài đã giao vẫn giữ phiên bản đang dùng."
          confirmLabel="Ngừng dùng rubric" inactive={busy} onConfirm={() => change('retire', rubric)}/>
      </div>}
      {rubric.definition.criteria.map(criterion => <details key={criterion.id}>
        <summary>{criterion.label}</summary>
        <p>{criterion.group ? `${criterion.group} · ` : ''}Tối đa {point(criterion.max)} điểm</p>
        <dl>{criterion.levels.map(level => <div key={level.id}>
          <dt>{point(level.score)} điểm</dt><dd>{level.description}</dd>
        </div>)}</dl>
      </details>)}
    </section>}
    {editable && !editing && <p><button ref={createButton} type="button" disabled={busy} onClick={startNew}>Tạo rubric</button></p>}
    {draft && <form className="app-panel rubric-editor" onSubmit={submit} aria-busy={busy}>
      <fieldset className="rubric-editor-body" disabled={busy}>
        <legend>{draft.revision ? 'Phiên bản mới' : 'Rubric mới'}</legend>
        <label>Tên rubric <input ref={titleField} value={draft.label} required maxLength={150}
          onChange={event => setDraft({ ...draft, label: event.target.value })}/></label>
        {draft.definition.criteria.map((criterion,index,criteria) => {
          const update = (fields: Partial<RubricCriterion>) => editCriteria(criteria.map(item => item.id === criterion.id ? { ...item, ...fields } : item));
          return <fieldset key={criterion.id} className="rubric-criterion">
            <legend>Tiêu chí {index + 1}</legend>
            <div className="rubric-fields">
              <label>Tên tiêu chí <input value={criterion.label} required maxLength={250} onChange={event => update({ label: event.target.value })}/></label>
              <label>Nhóm <input value={criterion.group ?? ''} maxLength={250} onChange={event => update({ group: event.target.value })}/></label>
            </div>
            {criterion.levels.map((level, levelIndex, levels) => {
              const updateLevel = (fields: Partial<RubricLevel>) => update({ levels: levels.map(item => item.id === level.id ? { ...item, ...fields } : item) });
              return <fieldset key={level.id} className="rubric-level">
                <legend>Mức {levelIndex + 1}</legend>
                <div className="rubric-level-fields">
                <label>Điểm <input value={level.score} required inputMode="decimal" maxLength={9}
                  onChange={event => updateLevel({ score: event.target.value })}/></label>{' '}
                <label>Mô tả <textarea value={level.description} required maxLength={4000}
                  onChange={event => updateLevel({ description: event.target.value })}/></label>{' '}
                <button type="button" disabled={levels.length === 1}
                  onClick={() => update({ levels: levels.filter(item => item.id !== level.id) })}>Bỏ mức này</button>
                </div>
              </fieldset>;
            })}
            <button type="button" disabled={criterion.levels.length >= 50}
              onClick={() => update({ levels: [...criterion.levels, newLevel()] })}>Thêm mức điểm</button>{' '}
            <button type="button" disabled={criteria.length === 1}
              onClick={() => editCriteria(criteria.filter(item => item.id !== criterion.id))}>Bỏ tiêu chí này</button>
          </fieldset>;
        })}
        <p><button type="button" disabled={draft.definition.criteria.length >= 100}
          onClick={() => editCriteria([...draft.definition.criteria, newCriterion()])}>Thêm tiêu chí</button></p>
        <div className="app-actions rubric-save">
          <button className="app-primary">{busy ? 'Đang lưu…' : 'Lưu rubric'}</button>
          <button type="button" onClick={() => { setMessage(''); setDraft(null); }}>Hủy</button>
        </div>
      </fieldset>
    </form>}
    <p role="status">{message}</p>
  </>;
}
