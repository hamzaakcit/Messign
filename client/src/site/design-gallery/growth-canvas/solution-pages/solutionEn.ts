import type { SolutionCopy } from './solutionTypes';

const storeEvents = 'Your store sends carts and orders to Messign through the API.';
const orders = 'Your customers’ orders are in Messign, through the API or an import.';
const emailConsent = 'The customer agreed to marketing email.';
const siteLive = 'Your website is live in Messign. In test mode, only your own test browsers see a pop-up.';

export const en: SolutionCopy = {
  notice: 'Prepared samples with fictional brands. Nothing here is generated, sent or saved.',
  see: 'See the playbook',
  access: 'How to get access',
  industryLabel: 'Industry',
  back: 'All solutions',
  seeAlso: 'See also',
  inbox: 'In the inbox',
  playbookSteps: 'Automations in this playbook',
  needs: 'What it needs',
  next: 'Next: {name}',
  again: 'Back to the first',
  explore: { journey: 'Explore Customer Journeys', campaign: 'Explore Email Marketing', popup: 'Explore On-site Marketing', push: 'Explore Web Push' },
  owners: { journey: 'Messign Engage · journey', campaign: 'Messign Engage · campaign', popup: 'Messign Engage · pop-up', push: 'Messign Engage · web push' },
  kinds: { start: 'Starts with', audience: 'Who', wait: 'Wait', check: 'Check', send: 'Send', show: 'Show', limit: 'Limit', result: 'Result', end: 'End' },
  pieces: {
    email: { name: 'Email', owner: 'Messign Engage', change: 'Change this email' },
    story: { name: 'Story', owner: 'Lucy Studio · content', change: 'Change this post' },
    popup: { name: 'Pop-up', owner: 'Messign Engage', change: 'Change this pop-up' },
  },
  messageLabel: { email: 'The email', whatsapp: 'The WhatsApp message', push: 'The notification', popup: 'The pop-up' },
  windowAlt: 'A cobalt running shoe with orange laces in a shop window at dusk',
  scenes: { cart: 'In the cart', ordered: 'Thank you, your order is in.', again: 'Welcome back. Your new order is in.' },
  sectors: {
    ecommerce: {
      name: 'E-commerce', product: 'Safari Runner',
      about: 'Safari Athletics, a fictional running store',
      title: 'E-commerce', headline: 'From the first visit to the next order.',
      lede: 'Catch a visitor before they leave, remind them of the cart, and give them a reason to come back.',
      showcase: { title: 'One launch, three places to see it.', text: 'A new shoe as an email, a story and a pop-up. The picture and the idea stay the same.' },
      playbook: { title: 'Four automations for an online store.', text: 'Each one is short, has a clear end, and says what it needs from your store.' },
      close: { title: 'Now change it yourself.', text: 'Open the Safari Runner email and put your own words, name and colours on it.', experience: 'Open the running shoe email' },
      open: 'Open the e-commerce page',
    },
    fashion: {
      name: 'Fashion', product: 'Harbour Sweater',
      about: 'Maison Velin, a fictional knitwear brand',
      title: 'Fashion', headline: 'Show the new season to the right people.',
      lede: 'Give loyal customers the first look, tell someone when their size is back, and stay useful after the parcel arrives.',
      showcase: { title: 'A season that looks like one season.', text: 'The first piece of the collection as an email, a story and a pop-up.' },
      playbook: { title: 'Four automations for a collection.', text: 'Two before the sale, one on the site and one after delivery.' },
      close: { title: 'Now make the season yours.', text: 'Open the Harbour Sweater email and put your own words, name and colours on it.', experience: 'Open the knitwear email' },
      open: 'Open the fashion page',
    },
    beauty: {
      name: 'Beauty', product: 'Lavender Night Cream',
      about: 'Auréa Skin, a fictional skincare brand',
      title: 'Beauty & Cosmetics', headline: 'Become part of the routine.',
      lede: 'Write when the jar may be running low, suggest the next step, and remember the day that matters.',
      showcase: { title: 'One quiet ritual, in three formats.', text: 'The night cream as an email, a story and a pop-up, in the same calm tone.' },
      playbook: { title: 'Four automations for a routine.', text: 'They follow what someone bought and the dates they gave you. You decide the timing.' },
      close: { title: 'Now try it with your own brand.', text: 'Open the night cream email and put your own words, name and colours on it.', experience: 'Open the skincare email' },
      open: 'Open the beauty page',
    },
  },
  goals: {
    cartRecovery: {
      name: 'Cart recovery', card: 'Remind, choose the channel, and stop at the order.', open: 'Open the cart recovery page',
      title: 'Cart recovery', headline: 'Bring the cart back.',
      lede: 'Remind people on a channel they agreed to, and stop the moment they order.',
      pathLabel: 'Illustration: a cart is left, a reminder follows, and an order ends the journey.',
      path: [
        { label: 'Your store', text: 'A cart is left behind' },
        { label: 'An hour later', text: 'One short reminder' },
        { label: 'An order', text: 'The journey ends, nothing more is sent' },
      ],
      story: {
        title: 'What Alex sees.', text: 'One sample customer, one cart, one reminder.',
        moments: [
          { title: 'The cart is left', text: 'Your store tells Messign that the cart changed.' },
          { title: 'The reminder arrives', text: 'It goes out only if Alex agreed to marketing email.' },
          { title: 'Alex orders', text: 'The order ends the journey, so the second reminder is never sent.' },
        ],
      },
      playbook: { title: 'Four ways back to the cart.', text: 'Start with the first. Add the others where they fit your store.' },
      close: { title: 'See what one order changes.', text: 'Move a sample cart journey through seven days and choose when the customer orders.', experience: 'Open the Time Machine' },
    },
    retention: {
      name: 'Retention', card: 'A second order, a refill, a quiet customer, a special day.', open: 'Open the retention page',
      title: 'Retention', headline: 'Give them a reason to return.',
      lede: 'Write after an order, before something runs out, or when a customer has gone quiet. Not to everyone at once.',
      pathLabel: 'Illustration: an order arrives, a message follows some time later, and the next order ends the journey.',
      path: [
        { label: 'Your store', text: 'An order arrives' },
        { label: 'Some days later', text: 'A message that fits the order' },
        { label: 'The next order', text: 'The journey ends' },
      ],
      story: {
        title: 'What Alex sees.', text: 'One sample customer, from the first order to the second.',
        moments: [
          { title: 'The first order', text: 'Your store sends the order to Messign.' },
          { title: 'A useful message', text: 'WhatsApp if Alex can get it, otherwise email.' },
          { title: 'The second order', text: 'It ends the journey. No further message follows.' },
        ],
      },
      playbook: { title: 'Four reasons to write.', text: 'Each starts from something you know about the customer.' },
      close: { title: 'Watch a quiet customer return.', text: 'Move a sample win-back journey through seven days and choose what the customer does.', experience: 'Open the Time Machine' },
    },
  },
  overview: {
    title: 'Solutions', kicker: 'Solutions', headline: 'Your industry. Your possibilities.',
    lede: 'Choose an industry. The brand, the picture, the messages and the automations change together.',
    automations: 'In its playbook', example: 'Change this example',
    goalsTitle: 'Or start from a goal.', goalsText: 'The same samples, arranged by what you want to happen.',
    teamTitle: 'How your team stays in control',
    team: { engagement: 'Customer engagement', automation: 'Automation', enterprise: 'Enterprise controls' },
    close: { title: 'Try it with your own brand.', text: 'The Experience Center has these samples ready to change.', experience: 'Open the Experience Center' },
  },
  plays: {
    reminders: {
      name: 'Two reminders', title: 'Remind them about the cart.', text: 'Two short emails and a clear end.',
      steps: [['start', 'A customer changes their cart'], ['wait', '{wait}'], ['send', 'Email: what is still in the cart'], ['wait', '{then}'], ['send', 'A second and last email'], ['end', 'An order ends it at any point']],
      needs: [storeEvents, emailConsent],
      by: {
        ecommerce: { wait: '1 hour', then: '1 day', message: { channel: 'email', subject: 'Still thinking it over?', headline: 'Your Safari Runner is still here.', body: 'It is waiting in your cart, in the size you chose.', button: 'Back to the cart' } },
        fashion: { wait: '3 hours', then: '1 day', message: { channel: 'email', subject: 'You left something warm behind', headline: 'The Harbour Sweater is still in your cart.', body: 'Take another look at the knit and the size guide.', button: 'Back to the cart' } },
        beauty: { wait: '1 hour', then: '2 days', message: { channel: 'email', subject: 'Your evening ritual is waiting', headline: 'Your night cream is still in the cart.', body: 'Lavender Night Cream, for the last quiet step of the day.', button: 'Back to the cart' } },
      },
    },
    channel: {
      name: 'Right channel', title: 'Use the channel they can get.', text: 'One reminder: WhatsApp for those who can get it, email for the rest.',
      steps: [['start', 'A customer changes their cart'], ['wait', '{wait}'], ['check', 'Can this customer get WhatsApp?'], ['send', 'WhatsApp if yes, email if not'], ['end', 'An order ends it']],
      needs: ['Meta has approved your WhatsApp template.', 'The customer agreed to marketing on that channel.', storeEvents],
      by: {
        ecommerce: { wait: '1 hour', message: { channel: 'whatsapp', body: 'Hi Alex, your Safari Runner is still in the cart.', button: 'Back to the cart' } },
        fashion: { wait: '3 hours', message: { channel: 'whatsapp', body: 'Hi Alex, the Harbour Sweater is still in your cart, in size M.', button: 'Back to the cart' } },
        beauty: { wait: '2 hours', message: { channel: 'whatsapp', body: 'Hi Alex, your Lavender Night Cream is still in the cart.', button: 'Back to the cart' } },
      },
    },
    onSite: {
      name: 'On the site', title: 'Ask while they are still there.', text: 'A small pop-up for a visitor who stopped moving with something in the cart.',
      steps: [['start', 'Something is added to the cart'], ['wait', '{wait} without activity'], ['show', 'A pop-up with the way to the cart'], ['limit', 'Once per visit, and not during checkout']],
      needs: ['Your site reports when something is added and when checkout starts.', siteLive],
      by: {
        ecommerce: { wait: '5 minutes', message: { channel: 'popup', format: 'slide', headline: 'Ready when you are.', body: 'Your Safari Runner is in the cart.', button: 'Go to the cart' } },
        fashion: { wait: '10 minutes', message: { channel: 'popup', format: 'slide', headline: 'Not sure about the size?', body: 'The size guide is one step from your cart.', button: 'See the size guide' } },
        beauty: { wait: '5 minutes', message: { channel: 'popup', format: 'slide', headline: 'Take your time.', body: 'Your night cream is in the cart.', button: 'Go to the cart' } },
      },
    },
    push: {
      name: 'Notification', title: 'Reach visitors you do not know by name.', text: 'A browser notification for people who added something and did not order.',
      steps: [['audience', 'Added to the cart in the last {wait}'], ['check', 'No order in the same days'], ['send', 'A notification, now or at a time you set'], ['result', 'See how many were accepted and clicked']],
      needs: ['The visitor accepted analytics and marketing on your site, and allowed notifications in the browser.', 'Your site reports carts and orders.', 'You start each one. It does not repeat by itself.'],
      by: {
        ecommerce: { wait: '2 days', message: { channel: 'push', title: 'Your cart is saved', body: 'The Safari Runner is still in it.', button: 'Open the cart' } },
        fashion: { wait: '3 days', message: { channel: 'push', title: 'Still in your cart', body: 'The Harbour Sweater, for the next cool evening.', button: 'Open the cart' } },
        beauty: { wait: '2 days', message: { channel: 'push', title: 'Tonight’s ritual is in your cart', body: 'Lavender Night Cream is still there.', button: 'Open the cart' } },
      },
    },
    second: {
      name: 'Second order', title: 'Ask for the second order.', text: 'One message after the first parcel has had time to be used.',
      steps: [['start', 'An order arrives'], ['wait', '{wait}'], ['check', 'Can this customer get WhatsApp?'], ['send', 'WhatsApp if yes, email if not'], ['end', 'A new order ends it']],
      needs: ['Your store sends orders to Messign through the API.', 'Meta has approved your WhatsApp template.', 'The customer agreed to marketing on that channel.'],
      by: {
        ecommerce: { wait: '14 days', message: { channel: 'whatsapp', body: 'Hi Alex, two weeks with the Safari Runner. The running socks that go with it are in the store.', button: 'See the socks' } },
        fashion: { wait: '21 days', message: { channel: 'whatsapp', body: 'Hi Alex, there is a scarf in the same yarn as your Harbour Sweater.', button: 'See the scarf' } },
        beauty: { wait: '10 days', message: { channel: 'whatsapp', body: 'Hi Alex, Lavender Body Cream goes with your night cream.', button: 'See the body cream' } },
      },
    },
    reorder: {
      name: 'Time for a new one', title: 'Write before they need the next one.', text: 'You know roughly how long your product lasts. Set the wait to match.',
      steps: [['start', 'An order with the {product}'], ['wait', '{wait}'], ['send', 'Email: time for the next one'], ['end', 'A new order ends it']],
      needs: ['You set the days. Messign does not predict when something runs out.', 'Your store sends the product with each order.', emailConsent],
      by: {
        ecommerce: { wait: '180 days', message: { channel: 'email', subject: 'How are your shoes doing?', headline: 'Time for a fresh pair?', body: 'It has been about six months since your Safari Runner.', button: 'See the shoe' } },
        fashion: { wait: '300 days', message: { channel: 'email', subject: 'Sweater weather again', headline: 'The cool evenings are back.', body: 'You had the Harbour Sweater last season. The new colours are here.', button: 'See the colours' } },
        beauty: { wait: '45 days', message: { channel: 'email', subject: 'Is your jar running low?', headline: 'Ready for the next jar?', body: 'You ordered Lavender Night Cream about six weeks ago.', button: 'Order again' } },
      },
    },
    winback: {
      name: 'Quiet customers', title: 'Write to customers who went quiet.', text: 'A segment is checked on a schedule. Whoever matches gets one email.',
      steps: [['start', 'Every 30 days, at the time you set'], ['audience', 'Ordered before, but not in the last {wait}'], ['send', 'Email: what is new since then'], ['end', 'Each customer gets it once']],
      needs: [orders, emailConsent],
      by: {
        ecommerce: { wait: '90 days', message: { channel: 'email', subject: 'New since your last run', headline: 'There is a new shoe to try.', body: 'The Safari Runner arrived after your last order.', button: 'See the shoe' } },
        fashion: { wait: '180 days', message: { channel: 'email', subject: 'A new season, since you were here', headline: 'The knitwear is new.', body: 'The Harbour Sweater opens this season.', button: 'See the season' } },
        beauty: { wait: '90 days', message: { channel: 'email', subject: 'It has been a while', headline: 'Your evening can be quiet again.', body: 'Lavender Night Cream is waiting where you left it.', button: 'See the cream' } },
      },
    },
    date: {
      name: 'Special day', title: 'Remember the day.', text: 'A birthday or an anniversary, once a year, a few days ahead.',
      steps: [['start', '{wait} before a date in the customer’s record'], ['send', 'Email: something for the day'], ['end', 'Comes round again next year']],
      needs: ['The date is in the customer’s record.', emailConsent],
      by: {
        ecommerce: { wait: '7 days', message: { channel: 'email', subject: 'Your birthday is coming up', headline: 'A birthday run?', body: 'Your day is next week. We picked a few things for it.', button: 'Take a look' } },
        fashion: { wait: '10 days', message: { channel: 'email', subject: 'Something for your birthday', headline: 'Wear something new that day.', body: 'Your birthday is coming up. Here is what we would put on.', button: 'Take a look' } },
        beauty: { wait: '7 days', message: { channel: 'email', subject: 'A quiet hour for your birthday', headline: 'Keep an evening for yourself.', body: 'Your birthday is next week. The Evening Set makes a good start.', button: 'See the set' } },
      },
    },
  },
  own: {
    exit: {
      name: 'Before they leave', title: 'Make an offer before they go.', text: 'A pop-up with your code, at the moment the visitor turns to leave.',
      steps: [['start', 'The mouse leaves the page at the top'], ['audience', 'New visitors'], ['show', 'A pop-up with your code'], ['limit', 'Once per visit']],
      needs: ['This moment exists on computers only. On phones, use time on the page or scrolling.', 'Your store has to accept the code. Messign shows it.', siteLive],
      message: { channel: 'popup', format: 'modal', coupon: true, headline: 'Before you run off.', body: 'Your first pair is ten percent less with this code.', button: 'Use the code' },
    },
    first: {
      name: 'First look', title: 'Let loyal customers in first.', text: 'One email to people who bought more than once, before the season opens.',
      steps: [['audience', 'Three or more orders in the last year'], ['check', 'Agreed to marketing email'], ['send', 'An email with the early link'], ['result', 'Hold some customers back to compare orders']],
      needs: ['You start it on the day. An email campaign cannot be scheduled.', orders],
      message: { channel: 'email', subject: 'You see it first', headline: 'The new season, a day early.', body: 'You have been with us for a while. Here is the Harbour Sweater before anyone else.', button: 'See the season' },
    },
    size: {
      name: 'Back in your size', title: 'Tell them their size is back.', text: 'One message to the person who asked for it.',
      steps: [['start', 'Your store reports: this customer’s size is back'], ['check', 'Can this customer get WhatsApp?'], ['send', 'WhatsApp if yes, email if not'], ['end', 'One message, then it ends']],
      needs: ['Your store keeps the list of who waits for which size, and sends the event.', 'Meta has approved your WhatsApp template.', 'The customer agreed to marketing on that channel.'],
      message: { channel: 'whatsapp', body: 'Hi Alex, the Harbour Sweater is back in size M.', button: 'See the sweater' },
    },
    launch: {
      name: 'Launch weekend', title: 'Announce it where they browse.', text: 'A pop-up on the knitwear pages, only while the launch lasts.',
      steps: [['start', 'A knitwear page opens'], ['show', 'A pop-up from the side'], ['limit', 'From Friday to Sunday, and not again once closed']],
      needs: [siteLive, 'You set the pages, the dates and the limit in the app.'],
      message: { channel: 'popup', format: 'slide', headline: 'The knitwear is here.', body: 'Start with the Harbour Sweater.', button: 'See the season' },
    },
    care: {
      name: 'After delivery', title: 'Be useful after the parcel.', text: 'Care advice a few days after delivery, when it is needed.',
      steps: [['start', 'Your store reports the delivery'], ['wait', '3 days'], ['send', 'Email: how to wash the knit'], ['end', 'One email, then it ends']],
      needs: ['Your store sends the delivery as an event.', emailConsent],
      message: { channel: 'email', subject: 'Keep your sweater for years', headline: 'Wash it cold, dry it flat.', body: 'Three minutes of care keep the Harbour Sweater in shape.', button: 'Read the care guide' },
    },
    next: {
      name: 'The next step', title: 'Suggest what goes with it.', text: 'One email about a product you picked for buyers of this one.',
      steps: [['start', 'An order with the night cream'], ['wait', '7 days'], ['send', 'Email: the product you picked'], ['end', 'A new order ends it']],
      needs: ['You choose the product. Messign does not recommend one.', 'Your store sends the product with each order.', emailConsent],
      message: { channel: 'email', subject: 'What goes with your night cream', headline: 'One more quiet step.', body: 'Lavender Body Cream has the same scent as your night cream.', button: 'See the body cream' },
    },
    hello: {
      name: 'First visit', title: 'Say hello on the first visit.', text: 'A short welcome for someone who does not know you yet.',
      steps: [['start', '10 seconds on the page'], ['audience', 'New visitors'], ['show', 'A welcome pop-up with your code'], ['limit', 'Once per visit']],
      needs: ['Your store has to accept the code. Messign shows it.', 'If you add a form, the answer is a lead. It is not consent to marketing email.', siteLive],
      message: { channel: 'popup', format: 'modal', coupon: true, headline: 'Your first quiet evening.', body: 'Ten percent less on your first night cream.', button: 'See the cream' },
    },
  },
};
