import React, {useMemo} from 'react';
import {
  detectAndSplitMathSegments,
  renderLatexOffline,
} from '../engines/mathRenderEngine';

interface MathInlineTextProps {
  text: string;
  className?: string;
}

/**
 * Renders plain text interleaved with inline or display LaTeX expressions using
 * offline bundled KaTeX. Falls back gracefully to clean readable notation if KaTeX
 * cannot parse an expression (never emits red `.katex-error` markup).
 */
export const MathInlineText: React.FC<MathInlineTextProps> = ({text, className}) => {
  const segments = useMemo(() => detectAndSplitMathSegments(text), [text]);

  if (segments.length === 0) return <>{text}</>;
  if (segments.length === 1 && segments[0].type === 'text') {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
        }
        const rendered = renderLatexOffline(seg.content, seg.display);
        if (rendered.usedKaTeX && rendered.html) {
          return (
            <span
              key={idx}
              className={
                seg.display
                  ? 'inline-block align-baseline mx-1 my-0.5'
                  : 'inline-block align-baseline mx-0.5'
              }
              dangerouslySetInnerHTML={{__html: rendered.html}}
            />
          );
        }
        return (
          <span key={idx} className="font-serif italic mx-0.5">
            {rendered.fallbackText}
          </span>
        );
      })}
    </span>
  );
};

interface MathExpressionProps {
  tex: string;
  displayMode?: boolean;
  className?: string;
}

export const MathExpression: React.FC<MathExpressionProps> = ({
  tex,
  displayMode = true,
  className = '',
}) => {
  const rendered = useMemo(
    () => renderLatexOffline(tex, displayMode),
    [tex, displayMode]
  );

  if (rendered.usedKaTeX && rendered.html) {
    return (
      <span
        className={className}
        dangerouslySetInnerHTML={{__html: rendered.html}}
      />
    );
  }
  return <span className={`font-serif italic ${className}`}>{rendered.fallbackText}</span>;
};
