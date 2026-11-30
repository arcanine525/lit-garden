'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usernamePattern } from '../../../shared/username';
import { ActionDialog } from '../../action-dialog';

type Account = {
  id: string; username: string; display_name: string; role: 'teacher' | 'student';
  status: 'active' | 'suspended' | 'provisioning';
  pending_identity_operation_id: string | null;
  drive_state: 'ready' | 'reconnect_required' | 'unavailable' | null;
};

const driveState = { ready: 'Đã kết nối', reconnect_required: 'Cần kết nối lại', unavailable: 'Không truy cập được' };
const userState = { active: 'Hoạt động', suspended: 'Đã khóa', provisioning: 'Chờ xử lý' };
const usernameHint = 'Dùng 3–30 ký tự gồm chữ thường a–z, số 0–9, dấu chấm (.) hoặc dấu gạch dưới (_).';

export function Accounts({ editable, role }: { editable: boolean; role: Account['role'] }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [directoryState, setDirectoryState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [credential, setCredential] = useState<{ username: string; password: string } | null>(null);
  const [verifiedStudent, setVerifiedStudent] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const latestLoad = useRef(0);
  const visibleAccounts = accounts.filter(account => account.role === role && (!query
    || account.username.includes(query) || account.display_name.toLocaleLowerCase('vi').includes(query)));

  async function load(signal?: AbortSignal) {
    const request = ++latestLoad.current;
    setDirectoryState('loading');
    try {
      const response = await fetch('/api/admin/accounts', { cache: 'no-store', signal });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (signal?.aborted || request !== latestLoad.current) return;
      setAccounts(result.accounts);
      setDirectoryState('ready');
    } catch {
      if (!signal?.aborted && request === latestLoad.current) setDirectoryState('error');
    }
  }

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, []);

  async function mutate(input: Record<string, unknown>, inDialog = false) {
    setBusy(true);
    setCredential(null);
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: crypto.randomUUID(), ...input })
      }).catch(() => { throw Error('Chưa kết nối được. Vui lòng thử lại.'); });
      const result = await response.json();
      if (!response.ok) {
        throw Error(result.error === 'REAUTH_REQUIRED' ? 'Phiên xác minh đã hết hạn. Hãy đăng nhập lại.' :
          result.error === 'ALREADY_EXISTS_OR_PENDING' ? 'Tài khoản đã có hoặc đang chờ xử lý.' : 'Chưa thực hiện được thao tác.');
      }
      if (result.temporaryPassword) {
        const username = typeof input.username === 'string' ? input.username : accounts.find(account => account.id === input.userId)?.username;
        setCredential({ password: result.temporaryPassword, username: username ?? '' });
      }
      setMessage(result.operation.state === 'committed' ? 'Đã lưu thay đổi.' :
        result.operation.state === 'unknown' ? 'Cần hoàn tất thay đổi trạng thái tài khoản.' :
          'Chưa xác nhận được mật khẩu. Cần người vận hành xử lý tài khoản.');
      await load();
    } catch (error) {
      if (inDialog) throw error;
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await mutate({ kind: 'create_teacher', username: data.get('username'), name: data.get('name') });
  }

  const feedback = <>
    {message && <p className="account-feedback" role="status">{message}</p>}
    {credential && <section className="account-password" aria-labelledby="issued-password">
      <h3 id="issued-password">Mật khẩu tạm</h3>
      <p>{credential.username && <strong>{credential.username} · </strong>}Mật khẩu tạm chỉ hiện cho lần cấp này.</p>
      <div className="app-actions"><code>{credential.password}</code>
        <button type="button" onClick={() => { setCredential(null); resultsHeading.current?.focus(); }}>Đã lưu</button>
      </div>
    </section>}
    {directoryState === 'loading' && <p className="account-feedback" role="status">Đang tải danh sách…</p>}
    {directoryState === 'error' && <div className="account-feedback app-actions">
      <span role="alert">Chưa tải được danh sách tài khoản.</span>
      <button type="button" onClick={() => void load()}>Thử lại</button>
    </div>}
    {directoryState === 'ready' && !visibleAccounts.length && <p className="account-feedback" role="status">
      {query ? 'Không tìm thấy tài khoản phù hợp.' : role === 'teacher' ? 'Chưa có tài khoản giáo viên.' : 'Chưa có tài khoản học sinh.'}
    </p>}
  </>;
  const readOnly = !editable || busy || directoryState !== 'ready';
  return role === 'teacher' ? <section className="app-panel account-directory" aria-label="Giáo viên" aria-busy={busy}>
      <h2 ref={resultsHeading} tabIndex={-1}>Tài khoản giáo viên</h2>
      <details className="account-create">
        <summary className="app-button app-primary">Cấp tài khoản giáo viên</summary>
        <form onSubmit={createTeacher} autoComplete="off">
          <div>
            <label htmlFor="teacher-username">Tên đăng nhập giáo viên</label>
            <input id="teacher-username" name="username" pattern={usernamePattern} minLength={3} maxLength={30}
              autoCapitalize="none" spellCheck={false} aria-describedby="teacher-username-hint" required
              onInvalid={event => {
                const field = event.currentTarget;
                let message = usernameHint;
                if (field.validity.valueMissing) message = 'Nhập tên đăng nhập giáo viên.';
                else if (field.value.includes('-')) message = 'Hãy thay dấu gạch ngang (-) bằng dấu chấm (.).';
                field.setCustomValidity(message);
              }}
              onInput={event => event.currentTarget.setCustomValidity('')}/>
            <small id="teacher-username-hint">{usernameHint} Bạn có thể dùng tên như teacher.demo.</small>
          </div>
          <div>
            <label htmlFor="teacher-name">Họ tên giáo viên</label>
            <input id="teacher-name" name="name" maxLength={100} required/>
          </div>
          <button className="app-primary" disabled={!editable || busy}>Cấp tài khoản</button>
        </form>
      </details>
      {feedback}
      <ul>{visibleAccounts.map(account => <li key={account.id}>
        <div><strong>{account.display_name}</strong>
          <small>{account.username} · Drive {account.drive_state ? driveState[account.drive_state] : 'chưa kết nối'}</small></div>
        <div className="app-actions">
        <span className={account.status === 'suspended' ? 'account-state suspended' : 'account-state'}>{userState[account.status]}</span>
        {account.pending_identity_operation_id
          ? <button disabled={readOnly} onClick={() => mutate({
            kind: 'reconcile', operationId: account.pending_identity_operation_id
          })}>Hoàn tất thay đổi</button>
          : <button disabled={readOnly || account.status === 'provisioning'} onClick={() => mutate({
          kind: account.status === 'suspended' ? 'resume_teacher' : 'suspend_teacher', userId: account.id
        })}>{account.status === 'suspended' ? 'Mở khóa' : 'Khóa tài khoản'}</button>}
        </div>
      </li>)}</ul>
    </section> : <section className="app-panel account-directory" aria-labelledby="students" aria-busy={busy}>
      <div className="account-search-head">
        <h2 id="students" ref={resultsHeading} tabIndex={-1}>
          {query && visibleAccounts.length === 1 ? 'Tài khoản đã tìm thấy' : 'Tài khoản học sinh'}
        </h2>
        <details className="account-search" open={!query}>
          <summary>{query ? 'Tìm lại' : 'Tìm tài khoản'}</summary>
          <form onSubmit={event => {
            event.preventDefault();
            setQuery(search.trim().toLocaleLowerCase('vi'));
            resultsHeading.current?.focus();
          }}>
            <label>Tên hoặc tên đăng nhập <input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
            <button type="submit">Tìm</button>
          </form>
        </details>
      </div>
      {query && <div className="account-filter"><span>Từ khóa <strong>{query}</strong></span>
        <button type="button" onClick={() => { setQuery(''); setSearch(''); resultsHeading.current?.focus(); }}>Xóa bộ lọc</button>
      </div>}
      {feedback}
      <ul>{visibleAccounts.map(account => <li key={account.id}>
        <div><strong>{account.display_name}</strong><small>{account.username}</small></div>
        <ActionDialog trigger="Đặt lại mật khẩu" title={`Đặt lại mật khẩu của ${account.display_name}?`}
          detail={`Phiên đăng nhập cũ sẽ hết hiệu lực. ${account.display_name} cần đổi mật khẩu tạm khi đăng nhập lại.`}
          confirmLabel="Xác nhận đặt lại" cancelLabel="Quay lại" inactive={readOnly} confirmInactive={verifiedStudent !== account.id}
          confirmation={<label className="app-checkbox">
            <input type="checkbox" aria-label="Đã xác minh danh tính người yêu cầu qua thông tin của lớp"
              checked={verifiedStudent === account.id}
              onChange={event => setVerifiedStudent(event.target.checked ? account.id : '')}/>
            Đã xác minh
          </label>}
          onOpen={() => setVerifiedStudent('')} onConfirm={async () => {
            if (verifiedStudent !== account.id) return;
            await mutate({ kind:'reset_student',userId:account.id,identityVerified:true },true);
            setVerifiedStudent('');
          }}/>
      </li>)}</ul>
    </section>;
}
