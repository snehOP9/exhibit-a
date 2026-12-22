import type {StorybookConfig} from '@storybook/nextjs-vite'
const config:StorybookConfig={stories:['../tests/**/*.stories.tsx'],framework:'@storybook/nextjs-vite',addons:['@storybook/addon-a11y'],staticDirs:['../public']}
export default config
