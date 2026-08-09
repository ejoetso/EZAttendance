import { useEffect, useState } from 'react';

export function useAppUrl() {
  const [appUrl, setAppUrl] = useState(() => window.location.origin);

  useEffect(() => {
    fetch('/api/config')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Config request failed')))
      .then(config => {
        if (config.appUrl) setAppUrl(String(config.appUrl).replace(/\/$/, ''));
      })
      .catch(error => console.error('Unable to load the LAN URL', error));
  }, []);

  return appUrl;
}
