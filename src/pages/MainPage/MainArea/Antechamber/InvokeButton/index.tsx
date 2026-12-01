import style from './index.module.less';

interface IInvokeButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
}

export default function InvokeButton({
  loading,
  className = '',
  disabled,
  ...rest
}: IInvokeButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      className={`${style.wrapper} ${className}`}
      disabled={loading || disabled}
      aria-label={loading ? '正在连接通话' : '开始语音通话'}
      aria-busy={!!loading}
      title={loading ? '正在连接…' : '开始语音通话'}
    >
      <span className={style.inner}>
        {loading ? (
          <span className={style.spinner} />
        ) : (
          <svg className={style.microphone} viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect
              x="11"
              y="4"
              width="10"
              height="17"
              rx="5"
              fill="currentColor"
              fillOpacity=".13"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M7.5 15.5V17a8.5 8.5 0 0017 0v-1.5M16 25.5V29M12 29h8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path d="M14 8v7" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity=".8" />
          </svg>
        )}
      </span>
    </button>
  );
}
