import { Fragment } from 'react';

type TypedTitleProps = {
  lines: string[];
  // 데스크톱 움직이는 장면에서만 한 글자씩 나타남. 모바일·정지 화면은 문장 전체가 한 번에 보임
  isTyped: boolean;
  className: string;
  'data-people'?: string;
  'data-cta'?: string;
};

/**
 * 09·10 제목. 글자마다 뒤에 커서를 하나씩 두고 지금 글자 뒤의 커서만 보여서, 커서가 움직여도 글자 자리가 바뀌지 않음.
 * 보조기술은 쪼갠 글자 대신 문장 전체를 읽음
 */
export function TypedTitle({ lines, isTyped, className, ...data }: TypedTitleProps) {
  return (
    <h2 {...data} className={className}>
      <span className="sr-only">{lines.join(' ')}</span>
      <span aria-hidden="true">
        {isTyped && <Cursor />}
        {lines.map((line, lineIndex) => (
          <Fragment key={line}>
            {lineIndex > 0 && <br />}
            {isTyped
              ? [...line].map((char, index) => (
                  <Fragment key={index}>
                    <span data-typing="char" className="invisible">
                      {char}
                    </span>
                    <Cursor />
                  </Fragment>
                ))
              : line}
          </Fragment>
        ))}
      </span>
    </h2>
  );
}

// 너비 3에 좌우 여백 4, -7이라 자리를 차지하지 않음
function Cursor() {
  return (
    <span
      data-typing="cursor"
      className="animate-caret -mr-7 ml-4 inline-block h-[0.95em] w-3 bg-white align-[-0.1em] opacity-0 motion-reduce:animate-none"
    />
  );
}
