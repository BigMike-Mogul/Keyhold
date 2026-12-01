import { Redirect } from 'expo-router';

/** Any unknown link (old deep link, typo, web preview path) goes to the home screen. */
export default function NotFound() {
  return <Redirect href="/" />;
}
