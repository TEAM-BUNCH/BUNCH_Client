import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import {
  FeedbackJoinError,
  JOIN_FAILED,
  feedbackClearCount,
  joinFeedback,
  type FeedbackSession,
} from './loader';

// 참여 폼. 값은 디자인 시스템 LabeledTextField·Button(sm)과 같은 모양(2026-12 토큰 값), 앱 토큰에 기대지 않음
const text = {
  heading: '화면 피드백 참여',
  name: '이름',
  namePlaceholder: '팀원에게 보일 이름',
  code: '서비스 코드',
  codePlaceholder: '팀 Discord에서 받은 코드',
  submit: '참여하기',
  submitting: '참여하는 중',
  close: '닫기',
} as const;

const ERROR_TEXT = 'text-xs leading-4 font-medium tracking-[0.25px] text-[#f04d29]';
const BUTTON_CLASS =
  'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] leading-5 font-semibold tracking-[-0.25px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#454edf] enabled:active:opacity-80 disabled:cursor-not-allowed disabled:bg-[#eaeaea] disabled:text-[#969aa0] forced-colors:border';

interface JoinFormProps {
  endpoint: string;
  onCancel: () => void;
  onJoined: (session: FeedbackSession) => void;
}

export function JoinForm({ endpoint, onCancel, onJoined }: JoinFormProps) {
  const headingId = useId();
  const nameId = useId();
  const codeId = useId();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);
  const disabled = !name.trim() || !code.trim() || pending;
  // 폼이 사라진 뒤(로그아웃·로그인 만료) 도착한 참여 응답은 버림
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    document.getElementById(nameId)?.focus();
  }, [nameId]);

  // Esc로 닫기. 한글 조합 취소·다른 레이어가 쓴 Esc·제출 중에는 닫지 않음
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || pending) return;
      onCancel();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onCancel, pending]);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setCodeError(undefined);
    setFormError(undefined);
    const controller = new AbortController();
    request.current = controller;
    const clearsAtStart = feedbackClearCount();
    try {
      const joined = await joinFeedback(endpoint, name.trim(), code.trim(), controller.signal);
      if (controller.signal.aborted) return;
      // 요청 중 로그아웃·만료로 지워졌으면 화면이 사라지기 전이어도 저장하지 않음
      if (feedbackClearCount() === clearsAtStart) onJoined(joined);
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof FeedbackJoinError ? error.message : JOIN_FAILED;
      setPending(false);
      // 코드가 틀린 것만 칸 오류(초점도 코드 칸으로), 서버·연결 문제는 폼 아래에
      if (error instanceof FeedbackJoinError && error.codeRejected) {
        setCodeError(message);
        document.getElementById(codeId)?.focus();
      } else setFormError(message);
    }
  };

  return (
    <form
      aria-labelledby={headingId}
      onSubmit={(event) => void submit(event)}
      className="fixed right-6 bottom-6 z-50 flex w-80 max-w-[calc(100%-3rem)] flex-col gap-3 rounded-[10px] bg-white p-6 text-[#121212] scheme-light shadow-[4px_5px_10px_rgba(0,0,0,0.14)]"
    >
      <h2 id={headingId} className="text-base">
        {text.heading}
      </h2>
      <Field
        id={nameId}
        label={text.name}
        name="feedback-name"
        maxLength={30}
        placeholder={text.namePlaceholder}
        value={name}
        onChange={setName}
      />
      <Field
        id={codeId}
        label={text.code}
        name="feedback-code"
        type="password"
        placeholder={text.codePlaceholder}
        value={code}
        error={codeError}
        onChange={(value) => {
          setCode(value);
          setCodeError(undefined);
        }}
      />
      {formError ? (
        <p role="alert" className={ERROR_TEXT}>
          {formError}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {pending ? text.submitting : ''}
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className={`${BUTTON_CLASS} bg-[#eaeaea] text-[#121212]`}
          onClick={onCancel}
          disabled={pending}
        >
          {text.close}
        </button>
        <button
          type="submit"
          className={`${BUTTON_CLASS} bg-[#25282d] text-white`}
          disabled={disabled}
        >
          {pending ? text.submitting : text.submit}
        </button>
      </div>
    </form>
  );
}

interface FieldProps {
  id: string;
  label: string;
  name: string;
  type?: 'text' | 'password';
  maxLength?: number;
  placeholder: string;
  value: string;
  error?: string | undefined;
  onChange: (value: string) => void;
}

/** 필수 입력란. 별표는 보이기만 하고 필수는 aria-required가 읽음, 오류는 입력란에 연결해 읽음 */
function Field({ id, label, error, onChange, ...props }: FieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-1">
        <label
          htmlFor={id}
          className="flex items-center gap-1 text-sm leading-5.25 font-semibold tracking-[-0.5px] text-[#25282d]"
        >
          {label}
          <span aria-hidden="true" className="text-base leading-6">
            *
          </span>
        </label>
        <input
          {...props}
          id={id}
          aria-label={label}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-[10px] border border-[#e1e2e5] bg-white px-4 py-3 text-sm leading-5.25 text-[#121212] outline-hidden placeholder:font-semibold placeholder:text-[#bcbec2] focus:border-[#25282d] focus:placeholder:text-transparent forced-colors:focus:outline-2 forced-colors:focus:outline-offset-2"
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
