'use client';

import { type ChangeEvent, type ComponentProps, type SubmitEvent, useRef, useState } from 'react';
import { LineCloseIcon, LineSearchIcon } from '../../../icons';
import { cn } from '../../../utils';
import { fieldText } from '../textField/fieldText';
import inputScale from '../textField/inputScale.module.css';

// form은 자체 검색 form이 있어 제외. 바깥 form에 붙으면 Enter 검색·reset 동기화가 그 form을 따르지 않음
export type SearchFieldProps = Omit<ComponentProps<'input'>, 'type' | 'ref' | 'form'> & {
  /** Enter(키보드의 검색 키)를 누를 때 현재 입력값과 함께 호출 */
  onSearch?: (query: string) => void;
  /** 입력창의 접근성 이름. placeholder로 label 대체 불가 */
  inputLabel?: string;
  /**
   * 있으면 입력값이 있을 때 지우기 버튼 표시. 누르면 호출 후 입력창으로 포커스 복귀
   * 값 비우기는 제어(`value`)면 호출자, 비제어면 이 컴포넌트 담당
   */
  onClear?: () => void;
  /** 지우기 버튼의 접근성 이름 */
  clearLabel?: string;
};

const isFilled = (value: ComponentProps<'input'>['value']) =>
  value !== undefined && value !== null && String(value) !== '';

/**
 * 검색 입력창(Figma `SearchField`). 상태 prop 없이 입력 상태로 결정
 * Default·Focused(포커스)·Editing·Filled(값, 포커스 여부로만 구분)·Disabled(`disabled`)
 */
export function SearchField({
  onSearch,
  inputLabel = '검색어',
  onClear,
  clearLabel = '검색어 지우기',
  disabled,
  className,
  placeholder = '글, 제목, 내용을 입력해주세요.',
  value,
  defaultValue,
  onChange,
  ...props
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isControlled = value !== undefined;
  // 비제어 입력은 값이 있는지만 추적
  const [uncontrolledFilled, setUncontrolledFilled] = useState(() => isFilled(defaultValue));
  const hasValue = isControlled ? isFilled(value) : uncontrolledFilled;
  const showClear = Boolean(onClear) && hasValue && !disabled && !props.readOnly;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch?.(inputRef.current?.value ?? '');
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) setUncontrolledFilled(event.target.value !== '');
    onChange?.(event);
  };

  const handleClear = () => {
    if (!isControlled && inputRef.current) {
      inputRef.current.value = '';
      setUncontrolledFilled(false);
    }
    onClear?.();
    inputRef.current?.focus();
  };

  // reset 이벤트는 값 복원·취소(preventDefault) 판정 전에 와서 다음 태스크에 실제 입력값으로 동기화
  // 마이크로태스크는 사용자 클릭 reset에서 복원 전에 돌아 쓰지 않음
  const handleReset = () => {
    if (isControlled) return;
    setTimeout(() => {
      if (inputRef.current) setUncontrolledFilled(inputRef.current.value !== '');
    }, 0);
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      onReset={handleReset}
      className={cn(
        'gap-s2 bg-surface-secondary py-s4 px-s6 flex w-full items-center rounded-full has-[input:disabled]:cursor-not-allowed',
        // 포커스 테두리는 키보드·고대비에서만. 터치·마우스(web `InputModality`의 data-input=pointer)면 Figma처럼 캐럿만 표시
        'focus-within:outline-primitive-gray-700 focus-within:outline-1 forced-colors:focus-within:outline-2',
        'not-forced-colors:in-data-[input=pointer]:focus-within:outline-none',
        'has-[input:disabled]:opacity-(--semantic-opacity-disabled)',
        className,
      )}
    >
      <LineSearchIcon size="sm" aria-hidden="true" className="text-icon-quaternary shrink-0" />
      {/* iOS 포커스 확대 방지용 16px→14px 축소(TextField와 같음). input은 block으로 높이 41px 유지 */}
      <div className={inputScale.inputSlot}>
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          placeholder={placeholder}
          aria-label={inputLabel}
          disabled={disabled}
          value={value}
          defaultValue={defaultValue}
          onChange={handleChange}
          className={cn(
            fieldText,
            // 포커스 시 안내 문구 숨김(Figma Focused)
            'block py-padding-p1 disabled:text-text-disabled focus:outline-none focus:placeholder:text-transparent disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden',
          )}
          {...props}
        />
      </div>
      {showClear ? (
        // 원 16, 터치 영역 32×32. 오른쪽 패딩까지 넓혀 원은 Figma 자리에 두고 입력창과 안 겹침, 좌우 비대칭이라 포커스 링은 원에 표시
        <button
          type="button"
          aria-label={clearLabel}
          onClick={handleClear}
          // Safari·터치에서 버튼을 누를 때 입력창 포커스 이탈 방지
          onMouseDown={(event) => event.preventDefault()}
          className="group/clear h-s14 -my-s4 -ml-s2 -mr-s6 pl-s2 pr-s6 text-icon-primary inline-flex shrink-0 cursor-pointer touch-manipulation items-center focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="bg-overlay-hover group-focus-visible/clear:outline-border-brand inline-flex size-4 rounded-full group-focus-visible/clear:outline-2 group-focus-visible/clear:outline-offset-2"
          >
            <LineCloseIcon size="sm" />
          </span>
        </button>
      ) : null}
    </form>
  );
}
