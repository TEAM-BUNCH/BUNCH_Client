import { advertisementHandlers } from './advertisements';
import { blockHandlers } from './blocks';
import { bunchHomeHandlers } from './bunchHome';
import { bunchOnboardingHandlers } from './bunchOnboarding';
import { bunchSearchHandlers } from './bunchSearch';
import { bundleEditHandlers } from './bundleEdit';
import { bundleExitHandlers } from './bundleExit';
import { bundlePhotoHandlers } from './bundlePhotos';
import { bundleHandlers } from './bundles';
import { commentHandlers } from './comments';
import { feedHandlers } from './feed';
import { followHandlers } from './follows';
import { invitationHandlers } from './invitations';
import { kokHandlers } from './koks';
import { likeHandlers } from './likes';
import { memberProfileHandlers } from './memberProfiles';
import { memberHandlers } from './members';
import { membershipHandlers } from './memberships';
import { notificationHandlers } from './notifications';
import { photoHandlers } from './photos';
import { placeHandlers } from './places';
import { pushDeviceHandlers } from './pushDevices';
import { pushPreferenceHandlers } from './pushPreferences';
import { recommendationHandlers } from './recommendations';
import { reportHandlers } from './reports';
import { sessionHandlers } from './session';
import { suspensionGuardHandler, suspensionHandlers } from './suspension';
import { termHandlers } from './terms';

export const handlers = [
  // 이용 제한된 회원은 예외 경로 밖 요청을 모두 거절하므로 가장 먼저 둠
  suspensionGuardHandler,
  ...suspensionHandlers,
  ...sessionHandlers,
  ...memberHandlers,
  ...memberProfileHandlers,
  ...pushPreferenceHandlers,
  ...pushDeviceHandlers,
  ...termHandlers,
  ...photoHandlers,
  ...placeHandlers,
  ...recommendationHandlers,
  ...bunchOnboardingHandlers,
  ...bunchSearchHandlers,
  ...invitationHandlers,
  // 번들 목록·현황은 `/bundles/:id`보다 먼저 맞아야 해서(먼저 맞는 handler 사용) 번들 handler 앞에 둠
  ...bunchHomeHandlers,
  ...membershipHandlers,
  ...followHandlers,
  ...feedHandlers,
  ...advertisementHandlers,
  ...likeHandlers,
  ...commentHandlers,
  ...reportHandlers,
  ...kokHandlers,
  ...blockHandlers,
  ...notificationHandlers,
  ...bundleHandlers,
  ...bundleEditHandlers,
  ...bundleExitHandlers,
  ...bundlePhotoHandlers,
];
