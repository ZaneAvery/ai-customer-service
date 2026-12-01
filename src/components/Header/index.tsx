import NetworkIndicator from '@/components/NetworkIndicator';
import styles from './index.module.less';

interface HeaderProps {
  children?: React.ReactNode;
  hide?: boolean;
}
export default function Header({ children, hide }: HeaderProps) {
  return (
    <div className={styles.header} style={{ display: hide ? 'none' : 'flex' }}>
      <div className={styles['header-logo']}>
        <div className={styles.brand} aria-label="Lumi">
          <span className={styles.brandMark}>
            <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <defs>
                <linearGradient
                  id="lumiGlow"
                  x1="5"
                  y1="5"
                  x2="34"
                  y2="36"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#78C9EA" />
                  <stop offset="0.55" stopColor="#8E9CE7" />
                  <stop offset="1" stopColor="#B79AE0" />
                </linearGradient>
              </defs>
              <path
                d="M20 5C22 14 26 18 35 20C26 22 22 26 20 35C18 26 14 22 5 20C14 18 18 14 20 5Z"
                fill="url(#lumiGlow)"
              />
              <path
                d="M20 12C21 17 23 19 28 20C23 21 21 23 20 28C19 23 17 21 12 20C17 19 19 17 20 12Z"
                fill="white"
                fillOpacity="0.9"
              />
              <circle cx="32" cy="8" r="2.5" fill="#B5A4E6" />
            </svg>
          </span>
          <span className={styles.brandName}>Lumi</span>
        </div>
      </div>
      <div className={styles.headerActions}>
        <NetworkIndicator />
        {children}
      </div>
    </div>
  );
}
