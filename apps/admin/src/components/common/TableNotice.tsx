import { Table } from '@app/design-system/admin';
import { ErrorRetry } from './ErrorRetry';

export type TableNoticeProps = {
  failed: boolean;
  emptyText: { title: string; description?: string | undefined };
  onRetry?: (() => void) | undefined;
  retrying?: boolean | undefined;
};

export function TableNotice({ failed, emptyText, onRetry, retrying }: TableNoticeProps) {
  return (
    <Table.Body>
      {/* grid-cols-1: 좁은 창에서 안내 행이 열 최소 폭만큼 표 밖으로 넘치는 것 방지 */}
      <Table.Row variant="text" className="grid-cols-1">
        <Table.Cell className="py-s16 gap-s2 flex flex-col items-center text-center">
          {failed ? (
            // 화면 읽기에는 화면의 상태 영역이 알려 여기 글자는 읽히지 않게
            <ErrorRetry speech="hidden" onRetry={() => onRetry?.()} retrying={retrying} />
          ) : (
            <>
              <span className="typography-body-2-regular text-text-tertiary">
                {emptyText.title}
              </span>
              {emptyText.description ? (
                <span className="typography-body-3-regular text-text-quaternary">
                  {emptyText.description}
                </span>
              ) : null}
            </>
          )}
        </Table.Cell>
      </Table.Row>
    </Table.Body>
  );
}
