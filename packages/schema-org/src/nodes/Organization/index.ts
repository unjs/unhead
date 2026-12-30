import type { Arrayable, InteractionCounter, NodeRelation, NodeRelations, OptionalSchemaOrgPrefix, PropertyValue, ResolvableDate, Thing } from '../../types'
import type { DefinedRegion } from '../DefinedRegion'
import type { ImageObject } from '../Image'
import type { MerchantReturnPolicy, MerchantReturnPolicyLink } from '../MerchantReturnPolicy'
import type { MonetaryAmount, QuantitativeValue } from '../MonetaryAmount'
import type { UnitPriceSpecification } from '../Offer'
import type { PostalAddress } from '../PostalAddress'
import { defineSchemaOrgResolver, resolveRelation } from '../../core'
import { interactionCounterResolver, propertyValueResolver } from '../../core/common'
import {
  asArray,
  IdentityId,
  idReference,
  isHomePage,
  isSiteIdentityId,
  prefixId,
  resolvableDateToDate,
  resolvableDateToIso,
  resolveDefaultType,
  resolveWithBase,
  setIfEmpty,
  withBase,
} from '../../utils'
import { definedRegionResolver } from '../DefinedRegion'
import { imageResolver } from '../Image'
import { merchantReturnPolicyResolver } from '../MerchantReturnPolicy'
import { monetaryAmountResolver, quantitativeValueResolver } from '../MonetaryAmount'
import { unitPriceSpecificationResolver } from '../Offer'
import { addressResolver } from '../PostalAddress'
import { PrimaryWebPageId } from '../WebPage'
import { PrimaryWebSiteId } from '../WebSite'

export interface ContactPoint extends Thing {
  '@type'?: 'ContactPoint'
  'contactType'?: string
  'email'?: string
  'telephone'?: string
  'areaServed'?: Arrayable<string | Thing>
  'availableLanguage'?: Arrayable<string>
}

export interface MemberProgramTier extends Thing {
  '@type'?: 'MemberProgramTier'
  'name': string
  'hasTierBenefit': Arrayable<OptionalSchemaOrgPrefix<'TierBenefitLoyaltyPoints' | 'TierBenefitLoyaltyPrice'>>
  'hasTierRequirement'?: NodeRelation<CreditCard | MonetaryAmount | UnitPriceSpecification | string>
  'membershipPointsEarned'?: number | NodeRelation<QuantitativeValue>
  'isTierOf'?: NodeRelation<MemberProgram>
  'url'?: string
}

export interface MemberProgram extends Thing {
  '@type'?: 'MemberProgram'
  'name': string
  'description': string
  'hasTiers': NodeRelations<MemberProgramTier>
  'url'?: string
}

export interface CreditCard extends Thing {
  '@type'?: 'CreditCard'
  'name': string
}

type FulfillmentType = OptionalSchemaOrgPrefix<'FulfillmentTypeCollectionPoint' | 'FulfillmentTypeDelivery'>
type ShippingDay = OptionalSchemaOrgPrefix<'Friday' | 'Monday' | 'Saturday' | 'Sunday' | 'Thursday' | 'Tuesday' | 'Wednesday'>

export interface ServicePeriod extends Thing {
  '@type'?: 'ServicePeriod'
  'businessDays'?: Arrayable<ShippingDay>
  'cutoffTime'?: string
  'duration'?: NodeRelation<QuantitativeValue>
}

type ShippingRate
  = | {
    orderPercentage: number
    weightPercentage?: never
  }
  | {
    orderPercentage?: never
    weightPercentage: number
  }

export type ShippingRateSettings = Thing & ShippingRate & {
  '@type'?: 'ShippingRateSettings'
}

export interface ShippingSeasonalOverride extends Thing {
  '@type'?: 'OpeningHoursSpecification'
  'dayOfWeek'?: Arrayable<ShippingDay>
  'opens'?: string
  'closes'?: string
  'validFrom'?: ResolvableDate
  'validThrough'?: ResolvableDate
}

export interface ShippingConditions extends Thing {
  '@type'?: 'ShippingConditions'
  'doesNotShip'?: boolean
  'numItems'?: NodeRelation<QuantitativeValue>
  'orderValue'?: NodeRelation<MonetaryAmount>
  'shippingDestination'?: NodeRelation<DefinedRegion>
  'shippingOrigin'?: NodeRelation<DefinedRegion>
  'seasonalOverride'?: NodeRelations<ShippingSeasonalOverride>
  'shippingRate'?: NodeRelation<MonetaryAmount | ShippingRateSettings>
  'transitTime'?: NodeRelation<ServicePeriod>
  'weight'?: NodeRelation<QuantitativeValue>
}

export interface ShippingService extends Thing {
  '@type'?: 'ShippingService'
  'shippingConditions': NodeRelations<ShippingConditions>
  'name'?: string
  'description'?: string
  'fulfillmentType'?: FulfillmentType
  'handlingTime'?: NodeRelation<ServicePeriod>
  'validForMemberTier'?: NodeRelations<MemberProgramTier>
}

/**
 * An organization such as a school, NGO, corporation, club, etc.
 */
export interface OrganizationSimple extends Thing {
  /**
   * A reference-by-ID to an image of the organization's logo.
   *
   * - The image must be 112x112px, at a minimum.
   * - Make sure the image looks how you intend it to look on a purely white background
   * (for example, if the logo is mostly white or gray,
   * it may not look how you want it to look when displayed on a white background).
   */
  logo?: NodeRelations<ImageObject | string>
  /**
   * The site's home URL.
   */
  url?: string
  /**
   * The name of the Organization.
   */
  name: string
  /**
   * An alternate name for the organization.
   */
  alternateName?: string
  /**
   * Customer service and other contact points.
   */
  contactPoint?: NodeRelations<ContactPoint>
  /**
   * A description of the organization.
   */
  description?: string
  /**
   * Data Universal Numbering System identifier. Google prefers `iso6523Code` with the `0060:` prefix.
   */
  duns?: string
  /**
   * An array of URLs representing declared social/authoritative profiles of the organization
   * (e.g., a Wikipedia page, or Facebook profile).
   */
  sameAs?: Arrayable<string>
  /**
   * An array of images which represent the organization (including the logo ), referenced by ID.
   */
  image?: NodeRelations<ImageObject | string>
  /**
   * A reference-by-ID to an PostalAddress piece.
   */
  address?: NodeRelations<PostalAddress>
  /**
   * The telephone number of the organization.
   */
  telephone?: string
  /**
   * The email address of the organization.
   */
  email?: string
  /**
   * The date the organization was founded. Date objects are written as YYYY-MM-DD.
   */
  foundingDate?: ResolvableDate
  /**
   * Global Location Number.
   */
  globalLocationNumber?: string
  /**
   * Merchant return policies used by the organization.
   */
  hasMerchantReturnPolicy?: NodeRelations<MerchantReturnPolicy | MerchantReturnPolicyLink>
  /**
   * Membership programs offered by the organization.
   */
  hasMemberProgram?: NodeRelations<MemberProgram>
  /**
   * Shipping services offered by the organization.
   */
  hasShippingService?: NodeRelations<ShippingService>
  /**
   * ISO 6523 organization identifier, in `ICD:identifier` format (e.g., `0060:123456789` for a DUNS number).
   */
  iso6523Code?: string
  /**
   * The registered legal name.
   */
  legalName?: string
  /**
   * Legal Entity Identifier. Google prefers `iso6523Code` with the `0199:` prefix.
   */
  leiCode?: string
  /**
   * North American Industry Classification System code.
   */
  naics?: string
  /**
   * The number of employees.
   */
  numberOfEmployees?: NodeRelation<QuantitativeValue>
  /**
   * Tax identifier.
   */
  taxID?: string
  /**
   * VAT identifier.
   */
  vatID?: string
  /**
   * Organization identifiers used by profile and merchant features.
   */
  identifier?: NodeRelations<PropertyValue | string>
  /**
   * Counts of interactions performed by the organization.
   */
  agentInteractionStatistic?: NodeRelations<InteractionCounter>
  /**
   * Counts of interactions with the organization.
   */
  interactionStatistic?: NodeRelations<InteractionCounter>
}

export interface Organization extends OrganizationSimple {}

const contactPointResolver = defineSchemaOrgResolver<ContactPoint>({
  defaults: {
    '@type': 'ContactPoint',
  },
})

const creditCardResolver = defineSchemaOrgResolver<CreditCard>({
  defaults: {
    '@type': 'CreditCard',
  },
})

export const memberProgramTierResolver = defineSchemaOrgResolver<MemberProgramTier>({
  defaults: {
    '@type': 'MemberProgramTier',
  },
  resolve(node, ctx) {
    node.hasTierBenefit = (Array.isArray(node.hasTierBenefit)
      ? node.hasTierBenefit.map(benefit => withBase(benefit, 'https://schema.org/'))
      : withBase(node.hasTierBenefit, 'https://schema.org/')) as MemberProgramTier['hasTierBenefit']
    if (node.hasTierRequirement) {
      const requirement = node.hasTierRequirement
      if (typeof requirement === 'object') {
        const types = asArray(requirement['@type']).filter(Boolean)
        if (types.includes('MonetaryAmount') || (!types.length && 'currency' in requirement)) {
          node.hasTierRequirement = resolveRelation(requirement as NodeRelation<MonetaryAmount>, ctx, monetaryAmountResolver)
        }
        else if (types.includes('UnitPriceSpecification') || (!types.length && 'price' in requirement)) {
          node.hasTierRequirement = resolveRelation(requirement as NodeRelation<UnitPriceSpecification>, ctx, unitPriceSpecificationResolver)
        }
        else {
          node.hasTierRequirement = resolveRelation(requirement as NodeRelation<CreditCard>, ctx, creditCardResolver)
        }
      }
    }
    // MemberProgram and MemberProgramTier may reference each other.
    // eslint-disable-next-line ts/no-use-before-define
    node.isTierOf = resolveRelation(node.isTierOf, ctx, memberProgramResolver)
    if (typeof node.membershipPointsEarned === 'object')
      node.membershipPointsEarned = resolveRelation(node.membershipPointsEarned, ctx, quantitativeValueResolver)
    if (node.url)
      node.url = resolveWithBase(ctx.meta.host, node.url)
    return node
  },
})

const memberProgramResolver = defineSchemaOrgResolver<MemberProgram>({
  defaults: {
    '@type': 'MemberProgram',
  },
  resolve(node, ctx) {
    node.hasTiers = resolveRelation(node.hasTiers, ctx, memberProgramTierResolver)
    if (node.url)
      node.url = resolveWithBase(ctx.meta.host, node.url)
    return node
  },
})

const servicePeriodResolver = defineSchemaOrgResolver<ServicePeriod>({
  defaults: {
    '@type': 'ServicePeriod',
  },
  resolve(node, ctx) {
    node.duration = resolveRelation(node.duration, ctx, quantitativeValueResolver)
    return node
  },
})

const shippingRateSettingsResolver = defineSchemaOrgResolver<ShippingRateSettings>({
  defaults: {
    '@type': 'ShippingRateSettings',
  },
})

const shippingSeasonalOverrideResolver = defineSchemaOrgResolver<ShippingSeasonalOverride>({
  defaults: {
    '@type': 'OpeningHoursSpecification',
  },
  resolve(node) {
    node.validFrom = resolvableDateToIso(node.validFrom)
    node.validThrough = resolvableDateToIso(node.validThrough)
    return node
  },
})

const shippingConditionsResolver = defineSchemaOrgResolver<ShippingConditions>({
  defaults: {
    '@type': 'ShippingConditions',
  },
  resolve(node, ctx) {
    node.numItems = resolveRelation(node.numItems, ctx, quantitativeValueResolver)
    node.orderValue = resolveRelation(node.orderValue, ctx, monetaryAmountResolver)
    node.seasonalOverride = resolveRelation(node.seasonalOverride, ctx, shippingSeasonalOverrideResolver)
    node.shippingDestination = resolveRelation(node.shippingDestination, ctx, definedRegionResolver)
    node.shippingOrigin = resolveRelation(node.shippingOrigin, ctx, definedRegionResolver)
    if (node.shippingRate) {
      const isSettings = typeof node.shippingRate === 'object'
        && ('orderPercentage' in node.shippingRate || 'weightPercentage' in node.shippingRate)
      node.shippingRate = isSettings
        ? resolveRelation(node.shippingRate as NodeRelation<ShippingRateSettings>, ctx, shippingRateSettingsResolver)
        : resolveRelation(node.shippingRate as NodeRelation<MonetaryAmount>, ctx, monetaryAmountResolver)
    }
    node.transitTime = resolveRelation(node.transitTime, ctx, servicePeriodResolver)
    node.weight = resolveRelation(node.weight, ctx, quantitativeValueResolver)
    return node
  },
})

const shippingServiceResolver = defineSchemaOrgResolver<ShippingService>({
  defaults: {
    '@type': 'ShippingService',
  },
  resolve(node, ctx) {
    if (node.fulfillmentType)
      node.fulfillmentType = withBase(node.fulfillmentType, 'https://schema.org/') as FulfillmentType
    node.handlingTime = resolveRelation(node.handlingTime, ctx, servicePeriodResolver)
    node.shippingConditions = resolveRelation(node.shippingConditions, ctx, shippingConditionsResolver)!
    node.validForMemberTier = resolveRelation(node.validForMemberTier, ctx, memberProgramTierResolver)
    return node
  },
})

/**
 * Describes an organization (a company, business or institution).
 * Most commonly used to identify the publisher of a WebSite.
 *
 * May be transformed into a more specific type
 * (such as Corporation or LocalBusiness) if the required conditions are met.
 */
export const organizationResolver
  = defineSchemaOrgResolver<Organization, Organization | string>({
    cast(node) {
      if (typeof node === 'string') {
        return {
          name: node,
        }
      }
      return node
    },
    defaults: {
      '@type': 'Organization',
    },
    idPrefix: ['host', IdentityId],
    resolve(node, ctx) {
      resolveDefaultType(node, 'Organization')
      if (node.foundingDate)
        node.foundingDate = resolvableDateToDate(node.foundingDate, ctx.resolveTemplateParams)
      node.address = resolveRelation(node.address, ctx, addressResolver)
      node.agentInteractionStatistic = resolveRelation(node.agentInteractionStatistic, ctx, interactionCounterResolver)
      node.contactPoint = resolveRelation(node.contactPoint, ctx, contactPointResolver)
      node.hasMemberProgram = resolveRelation(node.hasMemberProgram, ctx, memberProgramResolver)
      // A link-only policy resolves through the same resolver: every field it reads is optional at runtime.
      node.hasMerchantReturnPolicy = resolveRelation(node.hasMerchantReturnPolicy as NodeRelations<MerchantReturnPolicy> | undefined, ctx, merchantReturnPolicyResolver)
      node.hasShippingService = resolveRelation(node.hasShippingService, ctx, shippingServiceResolver)
      if (node.identifier) {
        const resolveIdentifier = (identifier: NodeRelation<PropertyValue | string>) => typeof identifier === 'string'
          ? identifier
          : resolveRelation(identifier as NodeRelation<PropertyValue>, ctx, propertyValueResolver)
        node.identifier = Array.isArray(node.identifier)
          ? node.identifier.map(resolveIdentifier)
          : resolveIdentifier(node.identifier)
      }
      node.interactionStatistic = resolveRelation(node.interactionStatistic, ctx, interactionCounterResolver)
      node.numberOfEmployees = resolveRelation(node.numberOfEmployees, ctx, quantitativeValueResolver)
      if (node.url)
        node.url = resolveWithBase(ctx.meta.host, node.url)
      // The identity also carries the host as its url when embedded in a relation
      // resolved without `root: true` (e.g. a JobPosting hiringOrganization), as
      // those never reach resolveRootNode. Only the site's own identity qualifies:
      // an external `@id` such as `https://partner.example/#identity` reduces to
      // the same graph key but must not inherit this site's host url.
      if (isSiteIdentityId(node['@id'], ctx.meta.host))
        setIfEmpty(node, 'url', ctx.meta.host)
      return node
    },
    resolveRootNode(node, ctx) {
      // Host-aware: an external `@id` like `https://partner.example/#identity`
      // reduces to the same `#identity` graph key, but only this site's own
      // identity may inherit the host url (and the related webSite/webPage wiring).
      const isIdentity = isSiteIdentityId(node['@id'], ctx.meta.host)
      const webPage = ctx.find(PrimaryWebPageId)
      // The site identity carries the host as its url; organizations elsewhere in
      // the graph (an event organizer, a publisher on someone else's site) must
      // not inherit it, only `createSchemaOrgIdentity()` marks the identity.
      if (isIdentity)
        setIfEmpty(node, 'url', ctx.meta.host)
      if (node.logo && isIdentity) {
        const logoInput = Array.isArray(node.logo) ? node.logo[0] : node.logo
        // Google expects a single logo, so use the first configured image.
        const logoNode = resolveRelation(logoInput, ctx, imageResolver, {
          root: true,
          afterResolve(logo) {
            logo['@id'] = prefixId(ctx.meta.host, '#logo')
            setIfEmpty(logo, 'caption', node.name)
          },
        })

        if (webPage && logoNode)
          setIfEmpty(webPage, 'primaryImageOfPage', idReference(logoNode))

        // Every Organization subtype inherits `logo`, and Google's Organization
        // guide puts it on the subtype's own node (its OnlineStore example), so
        // the identity keeps it whatever its type.
        node.logo = logoNode
      }

      // Default the homepage's about relation to the site identity.
      if (isIdentity && webPage && isHomePage(ctx.meta))
        setIfEmpty(webPage, 'about', idReference(node as Organization))

      const webSite = ctx.find(PrimaryWebSiteId)
      if (webSite && isIdentity)
        setIfEmpty(webSite, 'publisher', idReference(node as Organization))
    },
  })
