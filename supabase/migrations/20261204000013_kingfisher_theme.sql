-- KOTARE kingfisher logo and palette: navy for structure, kingfisher blue as accent,
-- orange only for small eye-catchers, warm sand for soft panels.
update public.site_settings
set theme = jsonb_set(
  jsonb_set(theme, '{brand}', coalesce(theme->'brand', '{}'::jsonb) || jsonb_build_object(
    'logoUrl', '/brand/kotare-logo.svg',
    'logoDarkUrl', '/brand/kotare-logo-white.svg',
    'faviconUrl', '/brand/favicon.svg',
    'logoHeight', 32)),
  '{colors}', coalesce(theme->'colors', '{}'::jsonb) || jsonb_build_object(
    'primary', '#0B1F2A',
    'accent', '#0A5C8A',
    'highlight', '#FF6A00',
    'soft', '#F5F1EA',
    'background', '#FFFFFF',
    'text', '#0B1F2A'));
