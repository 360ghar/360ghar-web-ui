/** A RERA number that wraps after a slash only, so no number group is split over two lines. */
import { Fragment } from 'react';

export const ReraNumber = ({ value }: { value: string }) =>
  value.split('/').map((group, i) => (
    <Fragment key={i}>
      {i > 0 ? (
        <>
          /<wbr />
        </>
      ) : null}
      {group}
    </Fragment>
  ));
